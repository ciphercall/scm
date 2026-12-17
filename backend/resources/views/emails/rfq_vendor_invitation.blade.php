<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>RFQ Invitation</title>
</head>
<body style="font-family: Arial, sans-serif; color: #0f172a; line-height: 1.6;">
    <p>Hello {{ $rfqVendor->vendor?->display_name ?? $rfqVendor->vendor?->legal_name ?? 'Vendor' }},</p>

    <p>
        You have been invited to submit a quotation for RFQ <strong>{{ $rfq->rfqNo }}</strong>
        ({{ $rfq->title }}).
    </p>

    <p>
        Submission deadline: <strong>{{ optional($rfqVendor->invitationExpiresAt)->format('Y-m-d H:i') }}</strong><br>
        Currency: <strong>{{ $rfq->currency }}</strong>
    </p>

    <p>
        Open your secure quotation page here:<br>
        <a href="{{ $portalUrl }}">{{ $portalUrl }}</a>
    </p>

    @if (!empty($rfq->instructions))
        <p>
            <strong>Instructions</strong><br>
            {{ $rfq->instructions }}
        </p>
    @endif

    <p>
        This link is unique to your invitation and remains valid until the RFQ expires.
    </p>
</body>
</html>