<dl class="control-detail-grid">
    @forelse ($rows as $row)
        <div class="control-detail-card">
            <dt class="control-detail-label">{{ $row['label'] }}</dt>
            <dd class="control-detail-value"><bdi>{{ $row['value'] }}</bdi></dd>
        </div>
    @empty
        <p class="control-detail-label">{{ __('control.no_details') }}</p>
    @endforelse
</dl>
