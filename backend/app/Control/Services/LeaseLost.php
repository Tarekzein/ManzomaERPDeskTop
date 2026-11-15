<?php

namespace App\Control\Services;

/** Internal signal: this worker no longer holds the operation (cancelled or taken over). */
class LeaseLost extends \RuntimeException {}
