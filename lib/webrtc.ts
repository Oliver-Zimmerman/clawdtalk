/**
 * Telnyx WebRTC Token Generation
 * 
 * Manages telephony credentials and JWT generation for WebRTC SDK authentication.
 * Used by mobile apps to make outbound calls via the Telnyx WebRTC SDK.
 */

const TELNYX_API_BASE = 'https://api.telnyx.com/v2';

interface TelephonyCredential {
  id: string;
  sip_username: string;
  sip_password: string;
  expires_at: string | null;
}

interface WebRTCTokenResult {
  jwt: string;
  sipUsername: string;
  expiresAt: string;
}

/**
 * Create a new telephony credential on the given connection.
 * Each user/device should have their own credential for proper isolation.
 */
export async function createTelephonyCredential(
  telnyxApiKey: string,
  connectionId: string,
  name: string,
  expiresAt?: Date
): Promise<TelephonyCredential> {
  const response = await fetch(`${TELNYX_API_BASE}/telephony_credentials`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${telnyxApiKey}`,
    },
    body: JSON.stringify({
      connection_id: connectionId,
      name,
      expires_at: expiresAt?.toISOString(),
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to create telephony credential: ${error}`);
  }

  const data = await response.json();
  return {
    id: data.data.id,
    sip_username: data.data.sip_username,
    sip_password: data.data.sip_password,
    expires_at: data.data.expires_at,
  };
}

/**
 * Generate a JWT token for a telephony credential.
 * The JWT is valid for 24 hours or until the credential expires.
 */
export async function generateWebRTCToken(
  telnyxApiKey: string,
  credentialId: string
): Promise<WebRTCTokenResult> {
  const response = await fetch(
    `${TELNYX_API_BASE}/telephony_credentials/${credentialId}/token`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${telnyxApiKey}`,
      },
    }
  );

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to generate WebRTC token: ${error}`);
  }

  const data = await response.json();
  
  // JWT is valid for 24 hours from now
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  
  return {
    jwt: data.data,
    sipUsername: '', // Will be set by caller from credential
    expiresAt,
  };
}

/**
 * List telephony credentials for a connection, optionally filtered by tag.
 */
export async function listTelephonyCredentials(
  telnyxApiKey: string,
  connectionId: string,
  tag?: string
): Promise<TelephonyCredential[]> {
  const params = new URLSearchParams({
    'filter[resource_id]': `connection:${connectionId}`,
    'filter[status]': 'active',
  });
  if (tag) {
    params.set('filter[tag]', tag);
  }

  const response = await fetch(
    `${TELNYX_API_BASE}/telephony_credentials?${params}`,
    {
      headers: {
        'Authorization': `Bearer ${telnyxApiKey}`,
      },
    }
  );

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to list telephony credentials: ${error}`);
  }

  const data = await response.json();
  return data.data.map((cred: Record<string, unknown>) => ({
    id: cred.id,
    sip_username: cred.sip_username,
    sip_password: cred.sip_password,
    expires_at: cred.expires_at,
  }));
}

/**
 * Get or create a telephony credential for a user.
 * Uses the user's API key hash as a tag for lookup.
 */
export async function getOrCreateCredentialForUser(
  telnyxApiKey: string,
  connectionId: string,
  userIdentifier: string
): Promise<TelephonyCredential> {
  // Use a hash of the user identifier as the credential name/tag
  const tag = `mobile_${userIdentifier.slice(0, 16)}`;
  
  // Check for existing active credential
  const existing = await listTelephonyCredentials(telnyxApiKey, connectionId, tag);
  if (existing.length > 0) {
    return existing[0];
  }
  
  // Create new credential with 30-day expiry
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const credential = await createTelephonyCredential(
    telnyxApiKey,
    connectionId,
    tag,
    expiresAt
  );
  
  return credential;
}
