<?php

namespace App\Support;

/** A conversion failure whose message is safe and actionable for the company administrator. */
class TransferException extends \RuntimeException
{
    public function __construct(public readonly string $errorCode, string $message)
    {
        parent::__construct($message);
    }
}
