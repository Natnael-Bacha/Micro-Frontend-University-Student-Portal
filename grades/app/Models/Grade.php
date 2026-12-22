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
     * Predefined assessments and their maximum scores. The maximums add up to 100.
     *
     * @var array<string, array{name: string, max_score: int}>
     */
    public const ASSESSMENTS = [
        'mid_exam' => ['name' => 'Mid Exam', 'max_score' => 20],
        'quiz' => ['name' => 'Quiz', 'max_score' => 10],
        'project' => ['name' => 'Project', 'max_score' => 20],
        'final_exam' => ['name' => 'Final Exam', 'max_score' => 50],
    ];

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

    /**
     * @return list<string>
     */
    public static function assessmentNames(): array
    {
        return array_values(array_column(self::ASSESSMENTS, 'name'));
    }

    public static function maxScoreFor(?string $assessment): ?int
    {
        foreach (self::ASSESSMENTS as $config) {
            if ($config['name'] === $assessment) {
                return $config['max_score'];
            }
        }

        return null;
    }

    protected $fillable = [
        'course_id',
        'course_code',
        'course_title',
        'semester',
        'student_id',
        'assessment',
        'score',
        'max_score',
        'graded_by',
    ];

    protected function casts(): array
    {
        return [
            'course_id' => 'integer',
            'student_id' => 'integer',
            'score' => 'float',
            'max_score' => 'float',
            'graded_by' => 'integer',
        ];
    }

    /**
     * @return Attribute<string, never>
     */
    protected function letterGrade(): Attribute
    {
        return Attribute::get(function (): string {
            $maxScore = $this->max_score > 0 ? $this->max_score : 100;
            $percentage = ($this->score / $maxScore) * 100;

            foreach (self::LETTER_SCALE as $letter => $minimumScore) {
                if ($percentage >= $minimumScore) {
                    return $letter;
                }
            }

            return 'F';
        });
    }
}
