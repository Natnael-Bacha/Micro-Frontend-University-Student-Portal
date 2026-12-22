<?php

namespace App\Providers;

use App\Contracts\PaymentGateway;
use App\Services\ChapaSandboxGateway;
use App\Services\SandboxPaymentGateway;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->bind(PaymentGateway::class, function (): PaymentGateway {
            $driver = (string) config('services.payment.driver', 'sandbox');

            if ($driver === 'chapa') {
                return new ChapaSandboxGateway(
                    secretKey: (string) config('services.payment.chapa_secret_key', ''),
                    baseUrl: (string) config('services.payment.chapa_base_url', 'https://api.chapa.co/v1'),
                );
            }

            return new SandboxPaymentGateway;
        });
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        JsonResource::withoutWrapping();
    }
}
