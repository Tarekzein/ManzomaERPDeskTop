<?php

namespace Tests\Feature;

use App\Modules\Finance\Models\Voucher;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Service\Models\CustomerUnit;
use App\Modules\Service\Models\MaintenanceProfile;
use App\Modules\Service\Models\ServiceRequest;
use App\Modules\Service\Models\ServiceVisit;
use App\Modules\Service\Services\MaintenanceService;
use Tests\TestCase;

class RoleFixesTest extends TestCase
{
    private function assigned(string $type = 'maintenance'): array
    {
        $tech = $this->asUserWithRole('technician');
        $other = $this->asUserWithRole('technician');
        $van = Warehouse::query()->create(['code' => 'VAN9', 'name' => 'Van', 'kind' => 'van', 'technician_id' => $tech->id, 'branch_id' => $this->warehouse->branch_id]);
        $filter = $this->product();
        $part = $this->product(['sale_price' => 80]);
        $main = $this->warehouse;
        $this->actingAs($this->admin);
        $this->warehouse = $van;
        $this->stockIn($part, 5, 30);
        $this->warehouse = $main;
        $party = $this->customer();
        $profile = MaintenanceProfile::query()->create(['product_id' => $filter->id, 'name' => 'RO', 'version' => 1]);
        $profile->stages()->create(['stage_key' => 'sediment', 'label_ar' => 'شمعة', 'label_en' => 'Sediment', 'replacement_product_id' => $part->id, 'interval_count' => 3, 'interval_unit' => 'months']);
        $unit = CustomerUnit::query()->create(['party_id' => $party->id, 'product_id' => $filter->id, 'profile_id' => $profile->id, 'unit_code' => 'OWN-1']);
        if ($type !== 'installation') {
            app(MaintenanceService::class)->install($unit, now()->subMonths(3)->toDateString());
        }
        $request = ServiceRequest::query()->create(['party_id' => $party->id, 'unit_id' => $unit->id, 'type' => $type, 'description' => 'Work']);
        $visit = ServiceVisit::query()->create(['request_id' => $request->id, 'technician_id' => $tech->id, 'warehouse_id' => $van->id, 'status' => 'scheduled', 'scheduled_start' => now()->utc(), 'scheduled_end' => now()->utc()->addHour()]);

        return [$tech, $other, $van, $part, $unit->refresh(), $visit];
    }

    public function test_assigned_technician_records_and_completes_only_their_own_visit(): void
    {
        [$tech, $other, $van, $part, $unit, $visit] = $this->assigned();
        $today = MaintenanceService::today();
        $body = ['request_id' => 999, 'technician_id' => $other->id, 'warehouse_id' => $this->warehouse->id, 'scheduled_start' => null, 'report' => 'Replaced the sediment stage',
            'parts' => [['product_id' => $part->id, 'quantity' => 1, 'unit_price' => 1, 'billing' => 'billable']],
            'stage_actions' => [['schedule_id' => $unit->schedules()->first()->id, 'action' => 'replace', 'replaced_on' => $today]]];
        $this->actingAs($other)->putJson('/api/service-visits/'.$visit->id, $body)->assertForbidden();
        $this->postJson('/api/service-visits/'.$visit->id.'/transition', ['status' => 'in_progress'])->assertForbidden();

        $this->actingAs($tech)->postJson('/api/service-visits/'.$visit->id.'/transition', ['status' => 'cancelled'])->assertForbidden();
        $this->postJson('/api/service-visits/'.$visit->id.'/transition', ['status' => 'in_progress'])->assertOk();
        $this->postJson('/api/service-visits', $body)->assertForbidden();
        $this->putJson('/api/service-visits/'.$visit->id, $body)->assertOk();
        $visit->refresh();
        // Planning and price sent by the technician are ignored.
        $this->assertSame([$tech->id, $van->id], [$visit->technician_id, $visit->warehouse_id]);
        $this->assertNotNull($visit->scheduled_start);
        $this->assertEquals(80, $visit->parts()->first()->unit_price);
        $this->withHeaders(['Idempotency-Key' => 'own-visit-key'])->postJson('/api/service-visits/'.$visit->id.'/complete', ['completed_on' => $today])->assertOk()->assertJsonPath('data.status', 'completed');
        $this->assertSame(4.0, (float) $part->balances()->where('warehouse_id', $van->id)->sum('quantity'));
        $this->putJson('/api/service-visits/'.$visit->id, $body)->assertUnprocessable();
        $this->postJson('/api/service-visits/'.$visit->id.'/invoice', [])->assertForbidden();
    }

    public function test_free_work_needs_approval_but_an_approved_line_can_be_completed(): void
    {
        [$tech, , , $part, , $visit] = $this->assigned();
        $free = ['report' => 'Warranty', 'parts' => [['product_id' => $part->id, 'quantity' => 1, 'billing' => 'warranty', 'free_reason' => 'Warranty']]];
        $this->actingAs($tech)->putJson('/api/service-visits/'.$visit->id, $free)->assertForbidden();
        $this->actingAs($this->admin)->putJson('/api/service-visits/'.$visit->id, $free + ['request_id' => $visit->request_id, 'technician_id' => $tech->id, 'warehouse_id' => $visit->warehouse_id])->assertOk();
        $this->assertSame($this->admin->id, $visit->parts()->first()->approved_by);
        $more = $free;
        $more['parts'][0]['quantity'] = 2;
        $this->actingAs($tech)->putJson('/api/service-visits/'.$visit->id, $more)->assertForbidden();
        $double = $free;
        $double['parts'][] = $free['parts'][0];
        $this->putJson('/api/service-visits/'.$visit->id, $double)->assertForbidden();
        $this->putJson('/api/service-visits/'.$visit->id, $free)->assertOk();
        $this->withHeaders(['Idempotency-Key' => 'warranty-key-1'])->postJson('/api/service-visits/'.$visit->id.'/complete', ['completed_on' => MaintenanceService::today()])->assertOk();
    }

    public function test_assigned_technician_confirms_their_installation(): void
    {
        [$tech, , , , $unit, $visit] = $this->assigned('installation');
        $this->actingAs($tech)->putJson('/api/service-visits/'.$visit->id, ['report' => 'Installed'])->assertOk();
        $this->withHeaders(['Idempotency-Key' => 'install-key-01'])->postJson('/api/service-visits/'.$visit->id.'/complete', ['completed_on' => MaintenanceService::today(), 'confirm_installation' => true])->assertOk();
        $this->assertSame('active', $unit->refresh()->status);
    }

    public function test_party_lists_and_vouchers_follow_the_kinds_a_user_may_see(): void
    {
        $customer = $this->customer();
        $supplier = $this->supplier();
        $cashier = $this->asUserWithRole('cashier');
        $this->actingAs($cashier);
        $ids = collect($this->getJson('/api/parties?per_page=0')->assertOk()->json('data'))->pluck('id');
        $this->assertTrue($ids->contains($customer->id));
        $this->assertFalse($ids->contains($supplier->id));
        $body = ['type' => 'payment', 'date' => now()->toDateString(), 'amount' => 50, 'cash_account_id' => $this->cash->id, 'method' => 'cash'];
        $this->postJson('/api/vouchers', $body + ['party_id' => $supplier->id])->assertForbidden();
        $this->postJson('/api/vouchers', $body + ['party_id' => $customer->id])->assertCreated();
        $this->assertSame(1, Voucher::query()->where('party_id', $customer->id)->count());
        $purchaser = $this->asUserWithRole('purchaser');
        $seen = collect($this->actingAs($purchaser)->getJson('/api/parties?per_page=0')->assertOk()->json('data'))->pluck('id');
        $this->assertTrue($seen->contains($supplier->id));
        $this->assertFalse($seen->contains($customer->id));
        $all = collect($this->actingAs($this->admin)->getJson('/api/parties?per_page=0')->json('data'))->pluck('id');
        $this->assertTrue($all->contains($supplier->id) && $all->contains($customer->id));
    }

    public function test_control_labels_do_not_share_a_key(): void
    {
        foreach (['ar', 'en'] as $locale) {
            preg_match_all("/^    '([a-z_]+)' =>/m", file_get_contents(lang_path($locale.'/control.php')), $keys);
            $this->assertSame([], array_keys(array_filter(array_count_values($keys[1]), fn ($n) => $n > 1)), $locale);
        }
        $this->assertSame('تحرير التخصيص', __('control.release', [], 'ar'));
        $this->assertSame('إصدار سطح المكتب', __('control.release_record', [], 'ar'));
    }
}
