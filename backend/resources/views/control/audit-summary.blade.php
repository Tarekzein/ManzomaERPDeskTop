<div class="control-audit-summary">
    @php($rows = \App\Control\Support\ControlDetails::rows($getRecord()->details ?? []))
    @forelse (array_slice($rows, 0, 3) as $row)
        <p><span class="control-detail-label">{{ $row['label'] }}:</span>
            <bdi>{{ \Illuminate\Support\Str::limit($row['value'], 32) }}</bdi></p>
    @empty
        <span class="control-detail-label">{{ __('control.no_details') }}</span>
    @endforelse
    @if (count($rows) > 3)
        <p class="control-detail-label">{{ __('control.more_details', ['count' => count($rows) - 3]) }}</p>
    @endif
</div>
