<?php

namespace App\Control\Resources\Pages\Concerns;

use Filament\Notifications\Notification;
use Illuminate\Validation\ValidationException;

trait HandlesControlErrors
{
    public function callMountedAction(array $arguments = []): mixed
    {
        $path = $this->getMountedActionSchema()?->getStatePath();
        try {
            return parent::callMountedAction($arguments);
        } catch (ValidationException $exception) {
            $errors = [];
            $serviceErrors = [];
            foreach ($exception->errors() as $key => $messages) {
                if (str_starts_with($key, 'mountedActions.')) {
                    $errors[$key] = $messages;
                } else {
                    $errors[$path ? $path.'.'.$key : $key] = $messages;
                    $serviceErrors = array_merge($serviceErrors, $messages);
                }
            }
            if ($serviceErrors) {
                Notification::make()->danger()->title(__('control.action_failed'))->body(e(implode(' ', $serviceErrors)))->send();
            }

            throw ValidationException::withMessages($errors);
        }
    }
}
