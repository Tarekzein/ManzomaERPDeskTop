<?php if (isset($component)) { $__componentOriginal166a02a7c5ef5a9331faf66fa665c256 = $component; } ?>
<?php if (isset($attributes)) { $__attributesOriginal166a02a7c5ef5a9331faf66fa665c256 = $attributes; } ?>
<?php $component = Illuminate\View\AnonymousComponent::resolve(['view' => 'filament-panels::components.page.index','data' => []] + (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag ? $attributes->all() : [])); ?>
<?php $component->withName('filament-panels::page'); ?>
<?php if ($component->shouldRender()): ?>
<?php $__env->startComponent($component->resolveView(), $component->data()); ?>
<?php if (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag): ?>
<?php $attributes = $attributes->except(\Illuminate\View\AnonymousComponent::ignoredParameterNames()); ?>
<?php endif; ?>
<?php $component->withAttributes([]); ?>
<?php \Livewire\Features\SupportCompiledWireKeys\SupportCompiledWireKeys::processComponentKey($component); ?>

    <style>
        .mz-up { display: grid; gap: 1.25rem; max-width: 46rem; }
        .mz-up-grid { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); }
        .mz-up-field { display: grid; gap: .375rem; }
        .mz-up-field > span { font-size: .875rem; font-weight: 500; color: var(--gray-950); }
        .dark .mz-up-field > span { color: #fff; }
        .mz-up-hint { font-size: .8125rem; color: var(--gray-500); margin: 0; }
        .mz-up-file { display: grid; gap: .5rem; place-items: center; text-align: center; padding: 1.5rem 1rem; border: 1.5px dashed var(--gray-300); border-radius: .75rem; cursor: pointer; }
        .dark .mz-up-file { border-color: var(--gray-700); }
        .mz-up-file:hover, .mz-up-file.is-over { border-color: var(--primary-500); }
        .mz-up-file input { position: absolute; width: 1px; height: 1px; opacity: 0; }
        .mz-up-file strong { font-size: .9375rem; overflow-wrap: anywhere; }
        .mz-up textarea.fi-input { min-height: 5rem; resize: vertical; width: 100%; }
        .mz-up-check { display: flex; gap: .5rem; align-items: center; font-size: .875rem; }
        .mz-up-bar { height: .625rem; border-radius: 999px; background: var(--gray-200); overflow: hidden; }
        .dark .mz-up-bar { background: var(--gray-700); }
        .mz-up-bar > div { height: 100%; width: 0; background: var(--primary-600); transition: width .3s ease; }
        .mz-up-stats { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .5rem; font-size: .8125rem; color: var(--gray-600); font-variant-numeric: tabular-nums; }
        .dark .mz-up-stats { color: var(--gray-400); }
        .mz-up-msg { font-size: .875rem; padding: .75rem 1rem; border-radius: .5rem; overflow-wrap: anywhere; }
        .mz-up-msg.is-error { background: var(--danger-50); color: var(--danger-700); }
        .mz-up-msg.is-ok { background: var(--success-50); color: var(--success-700); }
        .dark .mz-up-msg.is-error { background: color-mix(in oklab, var(--danger-500) 15%, transparent); color: var(--danger-300); }
        .dark .mz-up-msg.is-ok { background: color-mix(in oklab, var(--success-500) 15%, transparent); color: var(--success-300); }
        .mz-up-actions { display: flex; flex-wrap: wrap; gap: .75rem; }
        .mz-up [hidden] { display: none !important; }
    </style>

    <div wire:ignore>
        <?php if (isset($component)) { $__componentOriginalee08b1367eba38734199cf7829b1d1e9 = $component; } ?>
<?php if (isset($attributes)) { $__attributesOriginalee08b1367eba38734199cf7829b1d1e9 = $attributes; } ?>
<?php $component = Illuminate\View\AnonymousComponent::resolve(['view' => 'filament::components.section.index','data' => []] + (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag ? $attributes->all() : [])); ?>
<?php $component->withName('filament::section'); ?>
<?php if ($component->shouldRender()): ?>
<?php $__env->startComponent($component->resolveView(), $component->data()); ?>
<?php if (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag): ?>
<?php $attributes = $attributes->except(\Illuminate\View\AnonymousComponent::ignoredParameterNames()); ?>
<?php endif; ?>
<?php $component->withAttributes([]); ?>
<?php \Livewire\Features\SupportCompiledWireKeys\SupportCompiledWireKeys::processComponentKey($component); ?>

            <form class="mz-up" id="mz-release-upload" novalidate
                  data-endpoint="<?php echo e($endpoint); ?>" data-list="<?php echo e($listUrl); ?>" data-csrf="<?php echo e(csrf_token()); ?>" data-max="<?php echo e($maxBytes); ?>"
                  data-platforms='<?php echo json_encode($platforms, 15, 512) ?>'>
                <p class="mz-up-hint"><?php echo e(__('control.release_upload_help')); ?></p>

                <label class="mz-up-file" id="mz-drop">
                    <?php if (isset($component)) { $__componentOriginalbfc641e0710ce04e5fe02876ffc6f950 = $component; } ?>
<?php if (isset($attributes)) { $__attributesOriginalbfc641e0710ce04e5fe02876ffc6f950 = $attributes; } ?>
<?php $component = Illuminate\View\AnonymousComponent::resolve(['view' => 'filament::components.icon','data' => ['icon' => 'heroicon-o-arrow-up-tray','class' => 'h-8 w-8','style' => 'width:2rem;height:2rem;color:var(--primary-600)']] + (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag ? $attributes->all() : [])); ?>
<?php $component->withName('filament::icon'); ?>
<?php if ($component->shouldRender()): ?>
<?php $__env->startComponent($component->resolveView(), $component->data()); ?>
<?php if (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag): ?>
<?php $attributes = $attributes->except(\Illuminate\View\AnonymousComponent::ignoredParameterNames()); ?>
<?php endif; ?>
<?php $component->withAttributes(['icon' => 'heroicon-o-arrow-up-tray','class' => 'h-8 w-8','style' => 'width:2rem;height:2rem;color:var(--primary-600)']); ?>
<?php \Livewire\Features\SupportCompiledWireKeys\SupportCompiledWireKeys::processComponentKey($component); ?>

<?php echo $__env->renderComponent(); ?>
<?php endif; ?>
<?php if (isset($__attributesOriginalbfc641e0710ce04e5fe02876ffc6f950)): ?>
<?php $attributes = $__attributesOriginalbfc641e0710ce04e5fe02876ffc6f950; ?>
<?php unset($__attributesOriginalbfc641e0710ce04e5fe02876ffc6f950); ?>
<?php endif; ?>
<?php if (isset($__componentOriginalbfc641e0710ce04e5fe02876ffc6f950)): ?>
<?php $component = $__componentOriginalbfc641e0710ce04e5fe02876ffc6f950; ?>
<?php unset($__componentOriginalbfc641e0710ce04e5fe02876ffc6f950); ?>
<?php endif; ?>
                    <strong id="mz-file-label"><?php echo e(__('control.release_choose_file')); ?></strong>
                    <span class="mz-up-hint" id="mz-file-meta"><?php echo e(__('control.release_file_types')); ?></span>
                    <input type="file" id="mz-file" accept=".exe,.msi,.dmg,.pkg,.zip">
                </label>

                <div class="mz-up-grid">
                    <label class="mz-up-field">
                        <span><?php echo e(__('control.release_platform')); ?></span>
                        <?php if (isset($component)) { $__componentOriginal505efd9768415fdb4543e8c564dad437 = $component; } ?>
<?php if (isset($attributes)) { $__attributesOriginal505efd9768415fdb4543e8c564dad437 = $attributes; } ?>
<?php $component = Illuminate\View\AnonymousComponent::resolve(['view' => 'filament::components.input.wrapper','data' => []] + (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag ? $attributes->all() : [])); ?>
<?php $component->withName('filament::input.wrapper'); ?>
<?php if ($component->shouldRender()): ?>
<?php $__env->startComponent($component->resolveView(), $component->data()); ?>
<?php if (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag): ?>
<?php $attributes = $attributes->except(\Illuminate\View\AnonymousComponent::ignoredParameterNames()); ?>
<?php endif; ?>
<?php $component->withAttributes([]); ?>
<?php \Livewire\Features\SupportCompiledWireKeys\SupportCompiledWireKeys::processComponentKey($component); ?>

                            <?php if (isset($component)) { $__componentOriginal97dc683fe4ff7acce9e296503563dd85 = $component; } ?>
<?php if (isset($attributes)) { $__attributesOriginal97dc683fe4ff7acce9e296503563dd85 = $attributes; } ?>
<?php $component = Illuminate\View\AnonymousComponent::resolve(['view' => 'filament::components.input.select','data' => ['id' => 'mz-platform','required' => true]] + (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag ? $attributes->all() : [])); ?>
<?php $component->withName('filament::input.select'); ?>
<?php if ($component->shouldRender()): ?>
<?php $__env->startComponent($component->resolveView(), $component->data()); ?>
<?php if (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag): ?>
<?php $attributes = $attributes->except(\Illuminate\View\AnonymousComponent::ignoredParameterNames()); ?>
<?php endif; ?>
<?php $component->withAttributes(['id' => 'mz-platform','required' => true]); ?>
<?php \Livewire\Features\SupportCompiledWireKeys\SupportCompiledWireKeys::processComponentKey($component); ?>

                                <option value="">—</option>
                                <?php if(\Livewire\Mechanisms\ExtendBlade\ExtendBlade::isRenderingLivewireComponent()): ?><!--[if BLOCK]><![endif]--><?php \Livewire\Features\SupportCompiledWireKeys\SupportCompiledWireKeys::openLoop(); ?><?php endif; ?><?php $__currentLoopData = $platforms; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $key => $platform): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?><?php if(\Livewire\Mechanisms\ExtendBlade\ExtendBlade::isRenderingLivewireComponent()): ?><?php \Livewire\Features\SupportCompiledWireKeys\SupportCompiledWireKeys::startLoopIteration(); ?><?php endif; ?>
                                    <option value="<?php echo e($key); ?>"><?php echo e($platform['label']); ?></option>
                                <?php if(\Livewire\Mechanisms\ExtendBlade\ExtendBlade::isRenderingLivewireComponent()): ?><?php \Livewire\Features\SupportCompiledWireKeys\SupportCompiledWireKeys::endLoop(); ?><?php endif; ?><?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?><?php if(\Livewire\Mechanisms\ExtendBlade\ExtendBlade::isRenderingLivewireComponent()): ?><!--[if ENDBLOCK]><![endif]--><?php \Livewire\Features\SupportCompiledWireKeys\SupportCompiledWireKeys::closeLoop(); ?><?php endif; ?>
                             <?php echo $__env->renderComponent(); ?>
<?php endif; ?>
<?php if (isset($__attributesOriginal97dc683fe4ff7acce9e296503563dd85)): ?>
<?php $attributes = $__attributesOriginal97dc683fe4ff7acce9e296503563dd85; ?>
<?php unset($__attributesOriginal97dc683fe4ff7acce9e296503563dd85); ?>
<?php endif; ?>
<?php if (isset($__componentOriginal97dc683fe4ff7acce9e296503563dd85)): ?>
<?php $component = $__componentOriginal97dc683fe4ff7acce9e296503563dd85; ?>
<?php unset($__componentOriginal97dc683fe4ff7acce9e296503563dd85); ?>
<?php endif; ?>
                         <?php echo $__env->renderComponent(); ?>
<?php endif; ?>
<?php if (isset($__attributesOriginal505efd9768415fdb4543e8c564dad437)): ?>
<?php $attributes = $__attributesOriginal505efd9768415fdb4543e8c564dad437; ?>
<?php unset($__attributesOriginal505efd9768415fdb4543e8c564dad437); ?>
<?php endif; ?>
<?php if (isset($__componentOriginal505efd9768415fdb4543e8c564dad437)): ?>
<?php $component = $__componentOriginal505efd9768415fdb4543e8c564dad437; ?>
<?php unset($__componentOriginal505efd9768415fdb4543e8c564dad437); ?>
<?php endif; ?>
                    </label>
                    <label class="mz-up-field">
                        <span><?php echo e(__('control.release_version')); ?></span>
                        <?php if (isset($component)) { $__componentOriginal505efd9768415fdb4543e8c564dad437 = $component; } ?>
<?php if (isset($attributes)) { $__attributesOriginal505efd9768415fdb4543e8c564dad437 = $attributes; } ?>
<?php $component = Illuminate\View\AnonymousComponent::resolve(['view' => 'filament::components.input.wrapper','data' => []] + (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag ? $attributes->all() : [])); ?>
<?php $component->withName('filament::input.wrapper'); ?>
<?php if ($component->shouldRender()): ?>
<?php $__env->startComponent($component->resolveView(), $component->data()); ?>
<?php if (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag): ?>
<?php $attributes = $attributes->except(\Illuminate\View\AnonymousComponent::ignoredParameterNames()); ?>
<?php endif; ?>
<?php $component->withAttributes([]); ?>
<?php \Livewire\Features\SupportCompiledWireKeys\SupportCompiledWireKeys::processComponentKey($component); ?>

                            <?php if (isset($component)) { $__componentOriginal9ad6b66c56a2379ee0ba04e1e358c61e = $component; } ?>
<?php if (isset($attributes)) { $__attributesOriginal9ad6b66c56a2379ee0ba04e1e358c61e = $attributes; } ?>
<?php $component = Illuminate\View\AnonymousComponent::resolve(['view' => 'filament::components.input.index','data' => ['type' => 'text','id' => 'mz-version','dir' => 'ltr','maxlength' => '40','placeholder' => '1.0.0','autocomplete' => 'off','required' => true]] + (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag ? $attributes->all() : [])); ?>
<?php $component->withName('filament::input'); ?>
<?php if ($component->shouldRender()): ?>
<?php $__env->startComponent($component->resolveView(), $component->data()); ?>
<?php if (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag): ?>
<?php $attributes = $attributes->except(\Illuminate\View\AnonymousComponent::ignoredParameterNames()); ?>
<?php endif; ?>
<?php $component->withAttributes(['type' => 'text','id' => 'mz-version','dir' => 'ltr','maxlength' => '40','placeholder' => '1.0.0','autocomplete' => 'off','required' => true]); ?>
<?php \Livewire\Features\SupportCompiledWireKeys\SupportCompiledWireKeys::processComponentKey($component); ?>

<?php echo $__env->renderComponent(); ?>
<?php endif; ?>
<?php if (isset($__attributesOriginal9ad6b66c56a2379ee0ba04e1e358c61e)): ?>
<?php $attributes = $__attributesOriginal9ad6b66c56a2379ee0ba04e1e358c61e; ?>
<?php unset($__attributesOriginal9ad6b66c56a2379ee0ba04e1e358c61e); ?>
<?php endif; ?>
<?php if (isset($__componentOriginal9ad6b66c56a2379ee0ba04e1e358c61e)): ?>
<?php $component = $__componentOriginal9ad6b66c56a2379ee0ba04e1e358c61e; ?>
<?php unset($__componentOriginal9ad6b66c56a2379ee0ba04e1e358c61e); ?>
<?php endif; ?>
                         <?php echo $__env->renderComponent(); ?>
<?php endif; ?>
<?php if (isset($__attributesOriginal505efd9768415fdb4543e8c564dad437)): ?>
<?php $attributes = $__attributesOriginal505efd9768415fdb4543e8c564dad437; ?>
<?php unset($__attributesOriginal505efd9768415fdb4543e8c564dad437); ?>
<?php endif; ?>
<?php if (isset($__componentOriginal505efd9768415fdb4543e8c564dad437)): ?>
<?php $component = $__componentOriginal505efd9768415fdb4543e8c564dad437; ?>
<?php unset($__componentOriginal505efd9768415fdb4543e8c564dad437); ?>
<?php endif; ?>
                    </label>
                </div>

                <label class="mz-up-field">
                    <span><?php echo e(__('control.release_notes')); ?></span>
                    <?php if (isset($component)) { $__componentOriginal505efd9768415fdb4543e8c564dad437 = $component; } ?>
<?php if (isset($attributes)) { $__attributesOriginal505efd9768415fdb4543e8c564dad437 = $attributes; } ?>
<?php $component = Illuminate\View\AnonymousComponent::resolve(['view' => 'filament::components.input.wrapper','data' => []] + (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag ? $attributes->all() : [])); ?>
<?php $component->withName('filament::input.wrapper'); ?>
<?php if ($component->shouldRender()): ?>
<?php $__env->startComponent($component->resolveView(), $component->data()); ?>
<?php if (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag): ?>
<?php $attributes = $attributes->except(\Illuminate\View\AnonymousComponent::ignoredParameterNames()); ?>
<?php endif; ?>
<?php $component->withAttributes([]); ?>
<?php \Livewire\Features\SupportCompiledWireKeys\SupportCompiledWireKeys::processComponentKey($component); ?>

                        <textarea id="mz-notes" class="fi-input" maxlength="2000" rows="3" placeholder="<?php echo e(__('control.release_notes_placeholder')); ?>"></textarea>
                     <?php echo $__env->renderComponent(); ?>
<?php endif; ?>
<?php if (isset($__attributesOriginal505efd9768415fdb4543e8c564dad437)): ?>
<?php $attributes = $__attributesOriginal505efd9768415fdb4543e8c564dad437; ?>
<?php unset($__attributesOriginal505efd9768415fdb4543e8c564dad437); ?>
<?php endif; ?>
<?php if (isset($__componentOriginal505efd9768415fdb4543e8c564dad437)): ?>
<?php $component = $__componentOriginal505efd9768415fdb4543e8c564dad437; ?>
<?php unset($__componentOriginal505efd9768415fdb4543e8c564dad437); ?>
<?php endif; ?>
                </label>

                <label class="mz-up-check">
                    <?php if (isset($component)) { $__componentOriginal087b30d649cc1cfb7e9ea8930c92d47d = $component; } ?>
<?php if (isset($attributes)) { $__attributesOriginal087b30d649cc1cfb7e9ea8930c92d47d = $attributes; } ?>
<?php $component = Illuminate\View\AnonymousComponent::resolve(['view' => 'filament::components.input.checkbox','data' => ['id' => 'mz-publish','checked' => true]] + (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag ? $attributes->all() : [])); ?>
<?php $component->withName('filament::input.checkbox'); ?>
<?php if ($component->shouldRender()): ?>
<?php $__env->startComponent($component->resolveView(), $component->data()); ?>
<?php if (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag): ?>
<?php $attributes = $attributes->except(\Illuminate\View\AnonymousComponent::ignoredParameterNames()); ?>
<?php endif; ?>
<?php $component->withAttributes(['id' => 'mz-publish','checked' => true]); ?>
<?php \Livewire\Features\SupportCompiledWireKeys\SupportCompiledWireKeys::processComponentKey($component); ?>

<?php echo $__env->renderComponent(); ?>
<?php endif; ?>
<?php if (isset($__attributesOriginal087b30d649cc1cfb7e9ea8930c92d47d)): ?>
<?php $attributes = $__attributesOriginal087b30d649cc1cfb7e9ea8930c92d47d; ?>
<?php unset($__attributesOriginal087b30d649cc1cfb7e9ea8930c92d47d); ?>
<?php endif; ?>
<?php if (isset($__componentOriginal087b30d649cc1cfb7e9ea8930c92d47d)): ?>
<?php $component = $__componentOriginal087b30d649cc1cfb7e9ea8930c92d47d; ?>
<?php unset($__componentOriginal087b30d649cc1cfb7e9ea8930c92d47d); ?>
<?php endif; ?>
                    <?php echo e(__('control.release_publish_now')); ?>

                </label>

                <div id="mz-progress" hidden style="display:grid;gap:.5rem">
                    <div class="mz-up-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div id="mz-bar"></div></div>
                    <div class="mz-up-stats"><span id="mz-stat-bytes" dir="ltr"></span><span id="mz-stat-rate" dir="ltr"></span></div>
                </div>

                <div id="mz-message" class="mz-up-msg" role="status" hidden></div>

                <div class="mz-up-actions">
                    <?php if (isset($component)) { $__componentOriginal6330f08526bbb3ce2a0da37da512a11f = $component; } ?>
<?php if (isset($attributes)) { $__attributesOriginal6330f08526bbb3ce2a0da37da512a11f = $attributes; } ?>
<?php $component = Illuminate\View\AnonymousComponent::resolve(['view' => 'filament::components.button.index','data' => ['type' => 'submit','id' => 'mz-start','icon' => 'heroicon-o-arrow-up-tray']] + (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag ? $attributes->all() : [])); ?>
<?php $component->withName('filament::button'); ?>
<?php if ($component->shouldRender()): ?>
<?php $__env->startComponent($component->resolveView(), $component->data()); ?>
<?php if (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag): ?>
<?php $attributes = $attributes->except(\Illuminate\View\AnonymousComponent::ignoredParameterNames()); ?>
<?php endif; ?>
<?php $component->withAttributes(['type' => 'submit','id' => 'mz-start','icon' => 'heroicon-o-arrow-up-tray']); ?>
<?php \Livewire\Features\SupportCompiledWireKeys\SupportCompiledWireKeys::processComponentKey($component); ?>
<?php echo e(__('control.release_start')); ?> <?php echo $__env->renderComponent(); ?>
<?php endif; ?>
<?php if (isset($__attributesOriginal6330f08526bbb3ce2a0da37da512a11f)): ?>
<?php $attributes = $__attributesOriginal6330f08526bbb3ce2a0da37da512a11f; ?>
<?php unset($__attributesOriginal6330f08526bbb3ce2a0da37da512a11f); ?>
<?php endif; ?>
<?php if (isset($__componentOriginal6330f08526bbb3ce2a0da37da512a11f)): ?>
<?php $component = $__componentOriginal6330f08526bbb3ce2a0da37da512a11f; ?>
<?php unset($__componentOriginal6330f08526bbb3ce2a0da37da512a11f); ?>
<?php endif; ?>
                    <?php if (isset($component)) { $__componentOriginal6330f08526bbb3ce2a0da37da512a11f = $component; } ?>
<?php if (isset($attributes)) { $__attributesOriginal6330f08526bbb3ce2a0da37da512a11f = $attributes; } ?>
<?php $component = Illuminate\View\AnonymousComponent::resolve(['view' => 'filament::components.button.index','data' => ['type' => 'button','id' => 'mz-cancel','color' => 'gray','hidden' => true]] + (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag ? $attributes->all() : [])); ?>
<?php $component->withName('filament::button'); ?>
<?php if ($component->shouldRender()): ?>
<?php $__env->startComponent($component->resolveView(), $component->data()); ?>
<?php if (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag): ?>
<?php $attributes = $attributes->except(\Illuminate\View\AnonymousComponent::ignoredParameterNames()); ?>
<?php endif; ?>
<?php $component->withAttributes(['type' => 'button','id' => 'mz-cancel','color' => 'gray','hidden' => true]); ?>
<?php \Livewire\Features\SupportCompiledWireKeys\SupportCompiledWireKeys::processComponentKey($component); ?>
<?php echo e(__('control.release_cancel')); ?> <?php echo $__env->renderComponent(); ?>
<?php endif; ?>
<?php if (isset($__attributesOriginal6330f08526bbb3ce2a0da37da512a11f)): ?>
<?php $attributes = $__attributesOriginal6330f08526bbb3ce2a0da37da512a11f; ?>
<?php unset($__attributesOriginal6330f08526bbb3ce2a0da37da512a11f); ?>
<?php endif; ?>
<?php if (isset($__componentOriginal6330f08526bbb3ce2a0da37da512a11f)): ?>
<?php $component = $__componentOriginal6330f08526bbb3ce2a0da37da512a11f; ?>
<?php unset($__componentOriginal6330f08526bbb3ce2a0da37da512a11f); ?>
<?php endif; ?>
                    <?php if (isset($component)) { $__componentOriginal6330f08526bbb3ce2a0da37da512a11f = $component; } ?>
<?php if (isset($attributes)) { $__attributesOriginal6330f08526bbb3ce2a0da37da512a11f = $attributes; } ?>
<?php $component = Illuminate\View\AnonymousComponent::resolve(['view' => 'filament::components.button.index','data' => ['tag' => 'a','id' => 'mz-done','href' => ''.e($listUrl).'','color' => 'gray','hidden' => true]] + (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag ? $attributes->all() : [])); ?>
<?php $component->withName('filament::button'); ?>
<?php if ($component->shouldRender()): ?>
<?php $__env->startComponent($component->resolveView(), $component->data()); ?>
<?php if (isset($attributes) && $attributes instanceof Illuminate\View\ComponentAttributeBag): ?>
<?php $attributes = $attributes->except(\Illuminate\View\AnonymousComponent::ignoredParameterNames()); ?>
<?php endif; ?>
<?php $component->withAttributes(['tag' => 'a','id' => 'mz-done','href' => ''.e($listUrl).'','color' => 'gray','hidden' => true]); ?>
<?php \Livewire\Features\SupportCompiledWireKeys\SupportCompiledWireKeys::processComponentKey($component); ?>
<?php echo e(__('control.release_back')); ?> <?php echo $__env->renderComponent(); ?>
<?php endif; ?>
<?php if (isset($__attributesOriginal6330f08526bbb3ce2a0da37da512a11f)): ?>
<?php $attributes = $__attributesOriginal6330f08526bbb3ce2a0da37da512a11f; ?>
<?php unset($__attributesOriginal6330f08526bbb3ce2a0da37da512a11f); ?>
<?php endif; ?>
<?php if (isset($__componentOriginal6330f08526bbb3ce2a0da37da512a11f)): ?>
<?php $component = $__componentOriginal6330f08526bbb3ce2a0da37da512a11f; ?>
<?php unset($__componentOriginal6330f08526bbb3ce2a0da37da512a11f); ?>
<?php endif; ?>
                </div>
            </form>
         <?php echo $__env->renderComponent(); ?>
<?php endif; ?>
<?php if (isset($__attributesOriginalee08b1367eba38734199cf7829b1d1e9)): ?>
<?php $attributes = $__attributesOriginalee08b1367eba38734199cf7829b1d1e9; ?>
<?php unset($__attributesOriginalee08b1367eba38734199cf7829b1d1e9); ?>
<?php endif; ?>
<?php if (isset($__componentOriginalee08b1367eba38734199cf7829b1d1e9)): ?>
<?php $component = $__componentOriginalee08b1367eba38734199cf7829b1d1e9; ?>
<?php unset($__componentOriginalee08b1367eba38734199cf7829b1d1e9); ?>
<?php endif; ?>
    </div>

    <script>
    (() => {
        const form = document.getElementById('mz-release-upload');
        if (!form || form.dataset.ready) return;
        form.dataset.ready = '1';
        const t = <?php echo json_encode($messages, 15, 512) ?>;
        const platforms = JSON.parse(form.dataset.platforms);
        const $ = (id) => document.getElementById(id);
        const fileInput = $('mz-file'), drop = $('mz-drop');
        let file = null, busy = false, cancelled = false, releaseId = null;

        const fmt = (n) => {
            const u = ['B', 'KB', 'MB', 'GB']; let i = 0; let v = n;
            while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
            return (i ? v.toFixed(v >= 100 ? 0 : 1) : v) + ' ' + u[i];
        };
        const ext = (name) => (name.split('.').pop() || '').toLowerCase();
        const say = (text, kind) => { const m = $('mz-message'); m.textContent = text || ''; m.hidden = !text; m.className = 'mz-up-msg' + (kind ? ' is-' + kind : ''); };
        const setBusy = (value) => {
            busy = value;
            $('mz-start').hidden = value; $('mz-cancel').hidden = !value;
            form.querySelectorAll('input, select, textarea').forEach((el) => { el.disabled = value; });
        };
        const progress = (sent, total, rate) => {
            const pct = total ? Math.floor((sent / total) * 1000) / 10 : 0;
            $('mz-progress').hidden = false;
            $('mz-bar').style.width = pct + '%';
            $('mz-bar').parentElement.setAttribute('aria-valuenow', String(Math.floor(pct)));
            $('mz-stat-bytes').textContent = fmt(sent) + ' / ' + fmt(total) + ' (' + pct + '%)';
            $('mz-stat-rate').textContent = rate ? fmt(rate) + '/s · ' + Math.max(0, Math.ceil((total - sent) / rate / 60)) + ' min' : '';
        };

        const choose = (selected) => {
            if (!selected) return;
            file = selected;
            $('mz-file-label').textContent = file.name;
            $('mz-file-meta').textContent = fmt(file.size);
            const e = ext(file.name), lower = file.name.toLowerCase();
            let platform = '';
            if (['exe', 'msi'].includes(e)) platform = 'windows';
            else if (/arm64|aarch64|apple-?silicon/.test(lower)) platform = 'mac_arm64';
            else if (/x64|x86_64|intel/.test(lower)) platform = 'mac_x64';
            if (platform) $('mz-platform').value = platform;
            const version = file.name.match(/(\d+\.\d+\.\d+(?:-(?:alpha|beta|rc)[0-9.]*)?)/i);
            if (version && !$('mz-version').value) $('mz-version').value = version[1];
            say('');
        };
        fileInput.addEventListener('change', () => choose(fileInput.files[0]));
        ['dragenter', 'dragover'].forEach((n) => drop.addEventListener(n, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
        ['dragleave', 'drop'].forEach((n) => drop.addEventListener(n, (e) => { e.preventDefault(); drop.classList.remove('is-over'); }));
        drop.addEventListener('drop', (e) => { if (!busy) choose(e.dataTransfer.files[0]); });

        class UploadError extends Error { constructor(message, status) { super(message); this.status = status; } }
        const call = async (method, url, body, headers = {}) => {
            const response = await fetch(url, {
                method, body, credentials: 'same-origin',
                headers: { Accept: 'application/json', 'X-CSRF-TOKEN': form.dataset.csrf, 'X-Requested-With': 'XMLHttpRequest', ...headers },
            });
            let data = null;
            try { data = await response.json(); } catch (_) { data = null; }
            if (!response.ok) {
                if (response.status === 419 || response.status === 401) throw new UploadError(t.expired, response.status);
                const first = data && data.errors ? Object.values(data.errors)[0] : null;
                throw new UploadError((first && first[0]) || (data && data.message) || ('HTTP ' + response.status), response.status);
            }
            return data;
        };
        const json = (method, url, payload) => call(method, url, payload ? JSON.stringify(payload) : undefined, payload ? { 'Content-Type': 'application/json' } : {});
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        const storageKey = () => 'mz-release-upload:' + [file.name, file.size, file.lastModified, $('mz-platform').value, $('mz-version').value.trim()].join('|');
        const remember = (id) => { try { id ? localStorage.setItem(storageKey(), id) : localStorage.removeItem(storageKey()); } catch (_) {} };
        const remembered = () => { try { return localStorage.getItem(storageKey()); } catch (_) { return null; } };

        const run = async () => {
            const platform = $('mz-platform').value, version = $('mz-version').value.trim();
            if (!file) return say(t.needFile, 'error');
            if (!platform) return say(t.needPlatform, 'error');
            if (!/^[0-9A-Za-z][0-9A-Za-z.+_-]*$/.test(version)) return say(t.needVersion, 'error');
            if (!platforms[platform].extensions.includes(ext(file.name))) return say(t.badType.replace(':types', platforms[platform].extensions.map((x) => '.' + x).join(', ')), 'error');
            if (file.size > Number(form.dataset.max)) return say(t.tooLarge, 'error');

            setBusy(true); cancelled = false; say(t.preparing);
            try {
                let state = null;
                const saved = remembered();
                if (saved) {
                    try { state = await json('GET', form.dataset.endpoint + '/' + saved); } catch (_) { state = null; }
                    if (state && (state.status !== 'uploading' || state.size !== file.size)) state = null;
                    if (state) say(t.resuming);
                }
                if (!state) {
                    state = await json('POST', form.dataset.endpoint, {
                        platform, version, file_name: file.name, size: file.size,
                        notes: $('mz-notes').value.trim() || null, publish: $('mz-publish').checked,
                    });
                }
                releaseId = state.id; remember(releaseId);
                let offset = state.received, attempts = 0;
                const started = Date.now(), startOffset = offset;
                progress(offset, file.size, 0);
                while (offset < file.size) {
                    if (cancelled) return;
                    say(t.uploading);
                    try {
                        const next = await call('POST', form.dataset.endpoint + '/' + releaseId + '/chunk',
                            file.slice(offset, offset + state.chunk_bytes), { 'Content-Type': 'application/octet-stream', 'X-Upload-Offset': String(offset) });
                        offset = next.received; attempts = 0;
                        const seconds = (Date.now() - started) / 1000;
                        progress(offset, file.size, seconds > 1 ? (offset - startOffset) / seconds : 0);
                    } catch (error) {
                        if (cancelled) return;
                        if (error.status === 419 || error.status === 401 || error.status === 422 || error.status === 403) throw error;
                        if (++attempts > 10) throw new UploadError(t.paused);
                        say(t.retrying.replace(':n', attempts), 'error');
                        await wait(Math.min(30000, 1000 * 2 ** attempts));
                        try { offset = (await json('GET', form.dataset.endpoint + '/' + releaseId)).received; } catch (_) {}
                    }
                }
                say(t.verifying);
                const done = await json('POST', form.dataset.endpoint + '/' + releaseId + '/complete');
                remember(null); releaseId = null;
                progress(file.size, file.size, 0);
                say((done.status === 'published' ? t.done : t.doneHidden) + '  SHA-256: ' + done.sha256, 'ok');
                $('mz-start').hidden = true; $('mz-cancel').hidden = true; $('mz-done').hidden = false;
                busy = false;
            } catch (error) {
                setBusy(false);
                say(error.message + (releaseId && error.status !== 422 ? ' ' + t.resume : ''), 'error');
            }
        };

        form.addEventListener('submit', (e) => { e.preventDefault(); if (!busy) run(); });
        $('mz-cancel').addEventListener('click', async () => {
            cancelled = true;
            const id = releaseId;
            releaseId = null;
            if (id) { try { await json('DELETE', form.dataset.endpoint + '/' + id); } catch (_) {} remember(null); }
            setBusy(false); $('mz-progress').hidden = true; say(t.cancelled);
        });
        window.addEventListener('beforeunload', (e) => { if (busy) { e.preventDefault(); e.returnValue = t.leave; } });
    })();
    </script>
 <?php echo $__env->renderComponent(); ?>
<?php endif; ?>
<?php if (isset($__attributesOriginal166a02a7c5ef5a9331faf66fa665c256)): ?>
<?php $attributes = $__attributesOriginal166a02a7c5ef5a9331faf66fa665c256; ?>
<?php unset($__attributesOriginal166a02a7c5ef5a9331faf66fa665c256); ?>
<?php endif; ?>
<?php if (isset($__componentOriginal166a02a7c5ef5a9331faf66fa665c256)): ?>
<?php $component = $__componentOriginal166a02a7c5ef5a9331faf66fa665c256; ?>
<?php unset($__componentOriginal166a02a7c5ef5a9331faf66fa665c256); ?>
<?php endif; ?>
<?php /**PATH /Users/user/Documents/programming/manzoma-erp-desktop/backend/resources/views/control/desktop-release-upload.blade.php ENDPATH**/ ?>