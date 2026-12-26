<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\PlatformSetting;
use App\Models\PosDevice;
use App\Models\Store;
use App\Models\User;
use App\Services\BillingService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * The phone app's screens reading their data from the website (App\Support\AppPages). Needs MySQL:
 *   DB_CONNECTION=mysql DB_DATABASE=soipos_phpunit php artisan test --filter=AppPagesTest
 */
class AppPagesTest extends TestCase
{
    use RefreshDatabase;

    private Company $company;

    private Store $store;

    private User $owner;

    private string $token;

    protected function setUp(): void
    {
        parent::setUp();
        config(['session.driver' => 'database']); // kept between requests, like on the server
        PlatformSetting::setMany(['base_price' => 50, 'extra_store_price' => 30, 'trial_days' => 7, 'grace_days' => 7, 'renewal_notice_days' => 7]);
        $this->withoutVite();
        [$this->company, $this->store, $this->owner] = app(BillingService::class)->signUp('Kedai Ali', 'Kedai Ali HQ', ['name' => 'Ali', 'email' => 'ali@example.com', 'password' => 'secret-pass-1']);
        $this->company->update(['business_type' => 'shop']); // already answered the first question
        $this->token = PosDevice::issue($this->owner, $this->store->id);
    }

    /** One request of the app: nothing is remembered but what its token leads to. */
    private function app(string $method, string $path, array $data = [], string $on = '/home', ?string $token = null): TestResponse
    {
        $this->app['auth']->forgetGuards();
        foreach (['session', 'session.store', 'redirect'] as $service) { // each request has its own on the server
            $this->app->forgetInstance($service);
        }
        $this->defaultCookies = [];

        return $this->call($method, $path, $data, [], [], $this->transformHeadersToServerVars([
            'X-App-Token' => $token ?? $this->token, 'X-App-Page' => $on, 'X-Inertia' => 'true', 'X-Requested-With' => 'XMLHttpRequest',
            'Accept' => 'text/html, application/xhtml+xml', 'Origin' => 'capacitor://localhost',
        ]));
    }

    public function test_pages_answer_with_their_data_and_no_cookie(): void
    {
        $response = $this->app('GET', '/home')->assertOk()->assertHeader('X-Inertia', 'true')->assertHeader('Access-Control-Allow-Origin', 'capacitor://localhost')
            ->assertJsonPath('component', 'Home')->assertJsonPath('props.store.id', $this->store->id)->assertJsonPath('props.auth.user.name', 'Ali')->assertJsonPath('url', '/home');

        $this->assertStringContainsStringIgnoringCase('X-Inertia', $response->headers->get('Access-Control-Expose-Headers'));
        $this->assertNull($response->headers->get('Access-Control-Allow-Credentials'));
        $response->assertCookieMissing(config('session.cookie'));
    }

    public function test_other_websites_may_not_read_the_pages(): void
    {
        $this->withHeaders(['Origin' => 'https://evil.example'])->get('/login')->assertHeaderMissing('Access-Control-Allow-Origin');
    }

    public function test_messages_and_form_errors_arrive_on_the_page_the_app_is_on(): void
    {
        $this->app('PATCH', '/profile', ['name' => 'Ali Baba'], '/profile')->assertRedirect('/profile');
        $this->app('GET', '/profile')->assertJsonPath('props.flash.message', 'Profile saved.')->assertJsonPath('props.auth.user.name', 'Ali Baba');
        $this->app('GET', '/profile')->assertJsonPath('props.flash.message', null);

        $this->app('PATCH', '/profile', ['name' => ''], '/profile')->assertRedirect('/profile');
        $this->assertNotEmpty($this->app('GET', '/profile')->json('props.errors.name'));

        $this->app('PATCH', '/profile', ['name' => ''], '//evil.example')->assertRedirect('/');
    }

    public function test_a_token_that_is_wrong_or_ended_leads_to_the_login(): void
    {
        $this->app('GET', '/home', token: str_repeat('x', 64))->assertRedirect(route('login'));
        $this->app('GET', '/home')->assertOk();
        $this->owner->fresh()->update(['is_active' => false]);
        $this->app('GET', '/home')->assertRedirect(route('login'));
        $this->owner->fresh()->update(['is_active' => true]);
        PosDevice::query()->delete();
        $this->app('GET', '/home')->assertRedirect(route('login'));
    }

    public function test_changing_the_password_only_keeps_this_phone_signed_in(): void
    {
        $other = PosDevice::issue($this->owner, $this->store->id);
        $this->app('PUT', '/profile/password', ['current_password' => 'secret-pass-1', 'password' => 'brand-new-2', 'password_confirmation' => 'brand-new-2'], '/profile')->assertRedirect('/profile');
        $this->app('GET', '/profile')->assertOk()->assertJsonPath('props.flash.message', 'Password changed.');
        $this->app('GET', '/profile', token: $other)->assertRedirect(route('login'));
    }

    public function test_another_store_is_kept_and_gets_its_own_sign_in_for_the_pos(): void
    {
        $branch = app(BillingService::class)->createStore($this->company, 'Branch B');
        $this->app('POST', '/choose-store', ['store_id' => $branch->id], '/choose-store')->assertRedirect(route('dashboard'));
        $this->app('GET', '/home')->assertJsonPath('props.store.id', $branch->id);
        $new = $this->app('POST', '/pos/app')->assertCreated()->assertJsonPath('store_id', $branch->id)->json('token');
        $this->app('GET', '/home', token: $new)->assertJsonPath('props.store.id', $branch->id);
    }

    public function test_an_owner_without_an_open_store_reaches_the_company_page_and_can_log_out(): void
    {
        $this->store->update(['is_active' => false]);
        $token = $this->postJson('/api/app/login', ['email' => 'ali@example.com', 'password' => 'secret-pass-1'])->assertCreated()->assertJsonPath('store_id', null)->json('token');
        $this->app('GET', '/company', token: $token)->assertOk()->assertJsonPath('component', 'Company/Manage');

        $this->defaultHeaders = [];
        $this->withToken($token)->getJson('/api/pos/data')->assertUnauthorized();
        $this->withToken($token)->deleteJson('/api/pos/session')->assertOk();
        $this->app('GET', '/company', token: $token)->assertRedirect(route('login'));
    }

    public function test_someone_not_signed_in_can_ask_for_a_new_password(): void
    {
        $guest = 'guest-'.str_repeat('a', 36);
        $this->app('GET', '/forgot-password', token: $guest)->assertOk()->assertJsonPath('component', 'Auth/ForgotPassword');
        $this->app('POST', '/forgot-password', ['email' => 'not an email'], '/forgot-password', $guest)->assertRedirect('/forgot-password');
        $this->assertNotEmpty($this->app('GET', '/forgot-password', token: $guest)->json('props.errors.email'));
    }
}
