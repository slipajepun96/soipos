<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\PlatformSetting;
use App\Models\PosDevice;
use App\Models\Store;
use App\Models\User;
use App\Services\BillingService;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

/**
 * English and Malay: which one is shown, and what is translated. Needs MySQL:
 *   DB_CONNECTION=mysql DB_DATABASE=soipos_phpunit php artisan test --filter=LanguageTest
 */
class LanguageTest extends TestCase
{
    use RefreshDatabase;

    private Company $company;

    private Store $store;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();
        PlatformSetting::setMany(['base_price' => 50, 'extra_store_price' => 30, 'trial_days' => 7, 'grace_days' => 7, 'renewal_notice_days' => 7]);
        $this->withoutVite();
        [$this->company, $this->store, $this->owner] = app(BillingService::class)->signUp('Kedai Ali', 'Kedai Ali HQ', ['name' => 'Ali', 'email' => 'ali@example.com', 'password' => 'secret-pass-1']);
        $this->company->update(['business_type' => 'shop']);
    }

    private function assertLocale(string $locale, string $path = '/login', array $headers = []): void
    {
        $this->get($path, $headers)->assertOk()->assertSee('<html lang="'.$locale.'">', false)
            ->assertInertia(fn (AssertableInertia $page) => $page->where('locale', $locale));
    }

    public function test_a_visitor_gets_the_language_of_the_browser_until_they_choose(): void
    {
        $this->assertLocale('en');
        $this->assertLocale('ms', headers: ['Accept-Language' => 'ms-MY,ms;q=0.9,en;q=0.8']);
        $this->assertLocale('en', headers: ['Accept-Language' => 'zh-CN,zh;q=0.9']);

        $this->putJson('/language', ['locale' => 'ms'])->assertOk()->assertCookie('locale', 'ms');
        $this->withCookie('locale', 'ms')->assertLocale('ms', headers: ['Accept-Language' => 'en']);
        $this->withCookie('locale', 'xx')->assertLocale('en');
        $this->putJson('/language', ['locale' => 'fr'])->assertUnprocessable();
    }

    public function test_the_malay_address_is_always_malay_and_both_are_linked(): void
    {
        $this->assertLocale('ms', '/ms', ['Accept-Language' => 'en']);
        $this->assertLocale('ms', '/ms/privacy');
        $this->get('/')->assertSee('hreflang="ms" href="'.route('landing.ms').'"', false)->assertSee('hreflang="en" href="'.route('landing').'"', false);
        $this->get('/login')->assertDontSee('hreflang', false);
    }

    public function test_the_choice_of_an_account_follows_it_to_other_devices(): void
    {
        $this->actingAs($this->owner)->putJson('/language', ['locale' => 'ms'])->assertOk();
        $this->assertSame('ms', $this->owner->fresh()->locale);

        $this->withCookie('locale', 'en')->withSession(['store_id' => $this->store->id]);
        $this->assertLocale('ms', '/home');
        $this->put('/settings', [])->assertSessionHasErrors(['store_name' => 'Nama kedai diperlukan.']);
        $this->patch('/profile', ['name' => 'Ali'])->assertSessionHas('message', 'Profil disimpan.');
    }

    public function test_signing_up_keeps_the_language(): void
    {
        $this->withCookie('locale', 'ms')->post('/register', [
            'company_name' => 'Kedai Siti', 'store_name' => 'Kuantan', 'name' => 'Siti', 'email' => 'siti@example.com',
            'password' => 'secret-pass-1', 'password_confirmation' => 'secret-pass-1', 'accept_terms' => true,
        ])->assertRedirect();
        $this->assertSame('ms', User::firstWhere('email', 'siti@example.com')->locale);
    }

    public function test_the_app_says_which_language_it_is_in(): void
    {
        $this->owner->forceFill(['locale' => 'ms'])->save();
        $login = ['email' => 'ali@example.com', 'password' => 'wrong'];
        $this->postJson('/api/app/login', $login, ['X-Locale' => 'ms'])->assertJsonPath('errors.email.0', 'E-mel atau kata laluan salah.');
        $this->postJson('/api/app/login', $login)->assertJsonPath('errors.email.0', 'The email or password is wrong.'); // an app from before Malay
        $this->postJson('/api/app/login', ['password' => 'secret-pass-1'] + $login, ['X-Locale' => 'en'])->assertCreated()->assertJsonPath('user.locale', 'ms');

        $token = PosDevice::issue($this->owner, $this->store->id);
        $this->putJson('/api/pos/language', ['locale' => 'en'], ['Authorization' => "Bearer {$token}"])->assertOk();
        $this->assertSame('en', $this->owner->fresh()->locale);
        $this->getJson('/api/pos/data', ['Authorization' => 'Bearer nobody', 'X-Locale' => 'ms'])->assertUnauthorized()
            ->assertJsonPath('message', 'Anda telah dilog keluar. Log masuk semula.');
    }

    public function test_the_password_email_is_in_the_language_of_the_account(): void
    {
        $this->owner->forceFill(['locale' => 'ms'])->save();
        Notification::fake();
        $this->post('/forgot-password', ['email' => 'ali@example.com'])->assertSessionHasNoErrors();
        Notification::assertSentTo($this->owner, ResetPassword::class, fn ($notification, $channels, $notifiable, $locale) => $locale === 'ms');

        app()->setLocale('ms');
        $this->assertStringContainsString('Tetapkan semula kata laluan', (string) (new ResetPassword('x'))->toMail($this->owner)->render());
    }

    /** `npm run lang` finds texts without a translation; this finds translations that lost a value. */
    public function test_translations_keep_the_values_of_the_english_text(): void
    {
        foreach (['resources/js/locales/ms.json' => '/\{\{\w+\}\}|<\/?\w+>|%s/', 'lang/ms.json' => '/:[a-z]\w*/'] as $file => $values) {
            foreach (json_decode(file_get_contents(base_path($file)), true, flags: JSON_THROW_ON_ERROR) as $english => $malay) {
                $this->assertNotSame('', $malay, $english);
                preg_match_all($values, explode('|', $english)[0], $expected);
                preg_match_all($values, $malay, $actual);
                $this->assertEqualsCanonicalizing($expected[0], $actual[0], $english);
            }
        }
    }
}
