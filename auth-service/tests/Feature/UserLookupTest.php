<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

class UserLookupTest extends TestCase
{
    use RefreshDatabase;

    #[TestWith(['instructor'])]
    #[TestWith(['admin'])]
    public function test_instructors_and_admins_can_lookup_users_by_ids(string $role): void
    {
        $actor = $this->userWithRole($role);
        $first = $this->userWithRole('student', ['name' => 'Jane Student']);
        $second = $this->userWithRole('student', ['name' => 'John Student']);
        $this->userWithRole('student', ['name' => 'Not Requested']);

        $this->withToken($this->tokenFor($actor))
            ->getJson('/api/users/lookup?ids='.$first->id.','.$second->id)
            ->assertOk()
            ->assertJsonCount(2, 'users')
            ->assertJsonStructure([
                'users' => [
                    '*' => ['id', 'name', 'email'],
                ],
            ])
            ->assertJsonMissingPath('users.0.role')
            ->assertJsonFragment(['id' => $first->id, 'name' => 'Jane Student', 'email' => $first->email])
            ->assertJsonFragment(['id' => $second->id, 'name' => 'John Student', 'email' => $second->email]);
    }

    public function test_unknown_and_duplicate_ids_are_ignored(): void
    {
        $actor = $this->userWithRole('instructor');
        $student = $this->userWithRole('student', ['name' => 'Only Match']);

        $this->withToken($this->tokenFor($actor))
            ->getJson('/api/users/lookup?ids='.$student->id.','.$student->id.',999999')
            ->assertOk()
            ->assertJsonCount(1, 'users')
            ->assertJsonPath('users.0.id', $student->id)
            ->assertJsonPath('users.0.name', 'Only Match');
    }

    public function test_students_cannot_lookup_users(): void
    {
        $student = $this->userWithRole('student');
        $other = $this->userWithRole('student');

        $this->withToken($this->tokenFor($student))
            ->getJson('/api/users/lookup?ids='.$other->id)
            ->assertForbidden();
    }

    public function test_lookup_requires_authentication(): void
    {
        $this->getJson('/api/users/lookup?ids=1')->assertUnauthorized();
    }

    #[TestWith([''])]
    #[TestWith(['abc'])]
    #[TestWith(['1,,2'])]
    #[TestWith(['1;2'])]
    public function test_ids_must_be_a_comma_separated_list(string $ids): void
    {
        $actor = $this->userWithRole('admin');

        $this->withToken($this->tokenFor($actor))
            ->getJson('/api/users/lookup?ids='.urlencode($ids))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('ids');
    }

    public function test_ids_are_required(): void
    {
        $actor = $this->userWithRole('instructor');

        $this->withToken($this->tokenFor($actor))
            ->getJson('/api/users/lookup')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('ids');
    }

    /**
     * @param  array<string, mixed>  $overrides
     */
    private function userWithRole(string $role, array $overrides = []): User
    {
        $user = User::factory()->create($overrides);
        $user->forceFill(['role' => $role])->save();

        return $user;
    }

    private function tokenFor(User $user): string
    {
        return $user->createToken('auth-token')->plainTextToken;
    }
}
