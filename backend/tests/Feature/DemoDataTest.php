<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Core\Services\DemoDataService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** The Arabic sample company fills every area of the app, for every role. */
class DemoDataTest extends TestCase
{
    public function test_sample_company_covers_every_area(): void
    {
        app(DemoDataService::class)->seed();
        $this->assertBooksBalanced();

        foreach (['salesperson', 'sales_manager', 'accountant', 'storekeeper', 'cashier', 'purchaser', 'service_coordinator', 'technician'] as $role) {
            $this->assertTrue(User::role($role)->exists(), "No $role user");
        }
        $minimums = [
            'products' => 20, 'parties' => 14, 'party_contacts' => 4, 'taggables' => 5, 'party_addresses' => 5, 'product_serials' => 10, 'product_spare_parts' => 1,
            'customer_units' => 5, 'maintenance_profiles' => 2, 'unit_stage_schedules' => 9, 'maintenance_followups' => 2, 'followup_contacts' => 2, 'message_templates' => 2,
            'service_requests' => 6, 'service_visits' => 5, 'service_visit_parts' => 5, 'crm_leads' => 6, 'crm_opportunities' => 7, 'crm_activities' => 7, 'crm_tasks' => 10,
            'vouchers' => 15, 'cheques' => 4, 'journal_entries' => 30,
        ];
        foreach ($minimums as $table => $minimum) {
            $this->assertGreaterThanOrEqual($minimum, DB::table($table)->count(), $table);
        }
        $types = DB::table('trade_documents')->select('type', 'status')->distinct()->get()->map(fn ($r) => $r->type.':'.$r->status)->all();
        foreach (['sales_quotation:draft', 'sales_order:confirmed', 'sales_invoice:posted', 'sales_invoice:draft', 'sales_return:posted', 'purchase_order:confirmed', 'purchase_order:draft', 'purchase_invoice:posted', 'purchase_return:posted'] as $expected) {
            $this->assertContains($expected, $types);
        }
        $states = DB::table('service_visits')->distinct()->pluck('status')->all();
        foreach (['scheduled', 'in_progress', 'completed'] as $state) {
            $this->assertContains($state, $states);
        }
        $this->assertTrue(DB::table('stock_documents')->where('type', 'count')->where('status', 'in_progress')->exists());
        $this->assertTrue(DB::table('journal_entries')->where('status', 'draft')->exists());
        $this->assertTrue(DB::table('vouchers')->where('status', 'draft')->exists());
        $this->assertNotNull(DB::table('service_visits')->where('status', 'completed')->whereNotNull('invoice_id')->value('id'));

        // Names people see are Arabic.
        foreach (['products' => 'name', 'parties' => 'name', 'users' => 'name', 'warehouses' => 'name', 'service_requests' => 'description', 'crm_leads' => 'name', 'crm_tasks' => 'title'] as $table => $column) {
            foreach (DB::table($table)->pluck($column) as $value) {
                $this->assertMatchesRegularExpression('/\p{Arabic}/u', (string) $value, "$table.$column: $value");
            }
        }

        // A technician sees today's work for him.
        $technician = User::query()->where('username', 'tech')->firstOrFail();
        $token = $technician->createToken('test')->plainTextToken;
        $this->flushHeaders();
        $this->app['auth']->forgetGuards();
        $visits = $this->withToken($token)->getJson('/api/service-visits?when=today')->assertOk()->json('data');
        $this->assertGreaterThanOrEqual(2, count($visits));
    }

    public function test_demo_command_loads_once(): void
    {
        $this->assertSame(0, Artisan::call('erp:demo'));
        $this->assertSame(1, Artisan::call('erp:demo'));
    }
}
