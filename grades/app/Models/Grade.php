<?php

namespace App\Models;

use Database\Factories\GradeFactory;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Grade extends Model
{
    /** @use HasFactory<GradeFactory> */
    use HasFactory;

    /**
     * Minimum score for each letter, highest first.
     *
     * @var array<string, int>
     */
    private const LETTER_SCALE = [
        'A+' => 90,
        'A' => 85,
        'A-' => 80,
        'B+' => 75,
        'B' => 70,
        'B-' => 65,
        'C+' => 60,
        'C' => 50,
        'C-' => 45,
        'D' => 40,
    ];

    protected $fillable = [
        'course_id',
        'course_code',
        'course_title',
        'semester',
        'student_id',
        'score',
        'graded_by',
    ];

    protected function casts(): array
    {
        return [
            'course_id' => 'integer',
            'student_id' => 'integer',
            'score' => 'float',
            'graded_by' => 'integer',
        ];
    }

    /**
     * @return Attribute<string, never>
     */
    protected function letterGrade(): Attribute
    {
        return Attribute::get(function (): string {
            foreach (self::LETTER_SCALE as $letter => $minimumScore) {
                if ($this->score >= $minimumScore) {
                    return $letter;
                }
            }

            return 'F';
        });
    }
}
