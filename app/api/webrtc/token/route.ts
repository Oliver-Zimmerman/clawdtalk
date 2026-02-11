import { NextRequest, NextResponse } from 'next/server';
import { getOrCreateCredentialForUser, generateWebRTCToken } from '@/lib/webrtc';

/**
 * POST /api/webrtc/token
 * 
 * Generate a Telnyx WebRTC JWT token for mobile app authentication.
 * The mobile app uses this token with the Telnyx WebRTC SDK to make
 * outbound calls to the ClawdTalk phone number.
 * 
 * Request:
 *   { "api_key": "cc_live_xxx" }
 * 
 * Response:
 *   {
 *     "jwt": "eyJ...",
 *     "sip_username": "gencred_xxx",
 *     "number": "+15551234567",
 *     "pin": "1234",
 *     "expires_at": "2024-02-12T10:00:00Z"
 *   }
 * 
 * Environment variables required:
 *   - TELNYX_API_KEY: Telnyx API key for credential management
 *   - TELNYX_CREDENTIAL_CONNECTION_ID: The credential connection ID for WebRTC
 *   - CLAWDTALK_PHONE_NUMBER: The shared ClawdTalk phone number users dial
 * 
 * TODO: Integrate with actual user database for API key validation and PIN lookup
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { api_key } = body;

    if (!api_key || typeof api_key !== 'string') {
      return NextResponse.json(
        { error: 'Missing or invalid api_key' },
        { status: 400 }
      );
    }

    // Validate required environment variables
    const telnyxApiKey = process.env.TELNYX_API_KEY;
    const connectionId = process.env.TELNYX_CREDENTIAL_CONNECTION_ID;
    const clawdtalkNumber = process.env.CLAWDTALK_PHONE_NUMBER;

    if (!telnyxApiKey) {
      console.error('TELNYX_API_KEY not configured');
      return NextResponse.json(
        { error: 'Server configuration error' },
        { status: 500 }
      );
    }

    if (!connectionId) {
      console.error('TELNYX_CREDENTIAL_CONNECTION_ID not configured');
      return NextResponse.json(
        { error: 'Server configuration error' },
        { status: 500 }
      );
    }

    // TODO: Validate the ClawdTalk API key against user database
    // For now, we accept any api_key that matches the expected format
    if (!api_key.startsWith('cc_live_') && !api_key.startsWith('cc_test_')) {
      return NextResponse.json(
        { error: 'Invalid API key format' },
        { status: 401 }
      );
    }

    // TODO: Look up user's phone number and PIN from database
    // For now, return the shared number (PIN should come from user settings)
    const userPhoneNumber = clawdtalkNumber || '+1XXXXXXXXXX';
    const userPin = 'XXXX'; // TODO: Fetch from user record

    // Get or create a telephony credential for this user
    // Using api_key as the user identifier (hashed for privacy)
    const credential = await getOrCreateCredentialForUser(
      telnyxApiKey,
      connectionId,
      api_key
    );

    // Generate a short-lived JWT for the SDK
    const tokenResult = await generateWebRTCToken(telnyxApiKey, credential.id);

    return NextResponse.json({
      jwt: tokenResult.jwt,
      sip_username: credential.sip_username,
      number: userPhoneNumber,
      pin: userPin,
      expires_at: tokenResult.expiresAt,
    });

  } catch (error) {
    console.error('WebRTC token generation error:', error);
    return NextResponse.json(
      { error: 'Failed to generate token' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/webrtc/token
 * 
 * Health check / documentation endpoint.
 */
export async function GET() {
  return NextResponse.json({
    endpoint: '/api/webrtc/token',
    method: 'POST',
    description: 'Generate a Telnyx WebRTC JWT for mobile app authentication',
    request: {
      api_key: 'string (required) - Your ClawdTalk API key',
    },
    response: {
      jwt: 'string - Telnyx WebRTC JWT token (valid 24h)',
      sip_username: 'string - SIP username for debugging',
      number: 'string - ClawdTalk phone number to dial',
      pin: 'string - Your PIN for authentication',
      expires_at: 'string - ISO timestamp when token expires',
    },
  });
}
