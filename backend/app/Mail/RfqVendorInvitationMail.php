<?php

namespace App\Mail;

use App\Models\Rfq;
use App\Models\RfqVendor;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class RfqVendorInvitationMail extends Mailable
{
    use Queueable;
    use SerializesModels;

    public string $portalUrl;

    public function __construct(
        public readonly Rfq $rfq,
        public readonly RfqVendor $rfqVendor,
    ) {
        $frontendBaseUrl = rtrim((string) config('app.frontend_url', config('app.url')), '/');
        $this->portalUrl = $frontendBaseUrl . '/vendor-quotation-portal/' . $this->rfqVendor->invitationToken;
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'RFQ Invitation: ' . $this->rfq->rfqNo,
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.rfq_vendor_invitation',
        );
    }

    public function attachments(): array
    {
        return [];
    }
}