<?php

namespace Tests\Feature;

use App\Modules\Inventory\Models\Category;
use Tests\TestCase;

/** Categories and brands can be added from the item form with only a name. */
class QuickAddLookupsTest extends TestCase
{
    public function test_a_category_needs_only_a_name_and_gets_a_unique_generated_code(): void
    {
        $this->actingAs($this->admin);
        Category::query()->create(['code' => 'G00002', 'name' => 'Typed by hand']);
        $first = $this->postJson('/api/master/categories', ['name' => 'فلاتر منزلية'])->assertCreated()->json('data');
        $second = $this->postJson('/api/master/categories', ['name' => 'Spare parts'])->assertCreated()->json('data');
        $this->assertSame('G00001', $first['code']);
        $this->assertSame('G00003', $second['code'], 'A code already in use is skipped.');
        $this->postJson('/api/master/categories', ['code' => 'MINE', 'name' => 'Own code'])->assertCreated()->assertJsonPath('data.code', 'MINE');
        $this->putJson('/api/master/categories/'.$first['id'], ['name' => 'Renamed'])->assertUnprocessable()->assertJsonValidationErrors('code');
        $this->postJson('/api/master/categories', ['name' => ''])->assertUnprocessable();
    }

    public function test_a_brand_needs_only_a_unique_name_and_staff_without_product_rights_cannot_add(): void
    {
        $this->actingAs($this->admin);
        $this->postJson('/api/master/brands', ['name' => 'Aqua Pure'])->assertCreated();
        $this->postJson('/api/master/brands', ['name' => 'Aqua Pure'])->assertUnprocessable();
        $this->actingAs($this->asUserWithRole('salesperson'));
        $this->postJson('/api/master/brands', ['name' => 'Other'])->assertForbidden();
        $this->postJson('/api/master/categories', ['name' => 'Other'])->assertForbidden();
    }
}
