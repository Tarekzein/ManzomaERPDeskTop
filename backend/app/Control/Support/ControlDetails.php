<?php

namespace App\Control\Support;

use Illuminate\Support\Str;

class ControlDetails
{
    public static function eventLabel(string $event): string
    {
        return trans()->has('control.event_'.$event) ? __('control.event_'.$event) : Str::headline(str_replace('.', ' ', $event));
    }

    /** Flatten structured audit data into readable, escaped label/value rows. */
    public static function rows(array $details, string $prefix = ''): array
    {
        $rows = [];
        foreach ($details as $key => $value) {
            if (preg_match('/password|secret|token|private_key|activation_key|activation_hash|proof/i', (string) $key)) {
                continue;
            }
            $label = is_int($key) ? (string) ($key + 1) : (trans()->has('control.'.$key) && is_string(__('control.'.$key)) ? __('control.'.$key) : Str::headline($key));
            $label = $prefix ? $prefix.' · '.$label : $label;
            if (is_array($value)) {
                $rows = array_merge($rows, static::rows($value, $label));

                continue;
            }
            $display = match (true) {
                $value === null, $value === '' => __('control.not_recorded'),
                is_bool($value) => __('control.'.($value ? 'yes' : 'no')),
                in_array($key, ['status', 'previous_status'], true) && trans()->has('control.status_'.$value) => __('control.status_'.$value),
                $key === 'mode' && trans()->has('control.mode_'.$value) => __('control.mode_'.$value),
                default => (string) $value,
            };
            $rows[] = ['label' => $label, 'value' => $display];
        }

        return $rows;
    }
}
