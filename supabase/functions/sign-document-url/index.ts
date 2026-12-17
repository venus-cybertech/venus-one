import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

function buildCorsHeaders(req: Request): Record<string, string> {
  const configuredOrigin = Deno.env.get('ALLOWED_ORIGIN');
  const requestOrigin = req.headers.get('Origin');
  const allowOrigin = configuredOrigin || requestOrigin || 'https://bufogcathoyabdpoghbm.supabase.co';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

function normalizeBucketObjectPath(rawPath: string, bucketName: string): string {
  let clean = rawPath.trim().replace(/^\/+/, '');
  if (clean.startsWith(`${bucketName}/`)) {
    clean = clean.slice(bucketName.length + 1);
  } else if (clean.startsWith('customer-documents/')) {
    clean = clean.slice('customer-documents/'.length);
  } else if (clean.startsWith('application-documents/')) {
    clean = clean.slice('application-documents/'.length);
  }
  return clean;
}

function buildDownloadFilename(doc: {
  original_filename?: string | null;
  document_name?: string | null;
  storage_path?: string | null;
  file_path?: string | null;
  mime_type?: string | null;
}): string {
  const mime = String(doc.mime_type || '').toLowerCase();
  const extFromMime = mime.includes('pdf')
    ? 'pdf'
    : mime.includes('png')
    ? 'png'
    : mime.includes('jpeg') || mime.includes('jpg')
    ? 'jpg'
    : '';
  const pathLeaf = String(doc.storage_path || doc.file_path || '').split('/').pop() || '';
  const pathExtMatch = pathLeaf.match(/\.([a-zA-Z0-9]{2,5})$/);
  const ext = (pathExtMatch?.[1] || extFromMime || 'pdf').toLowerCase();

  const orig = String(doc.original_filename || '').trim();
  if (orig) {
    const cleanOrig = orig.replace(/[\\/:*?"<>|]+/g, '_').slice(0, 100);
    return /\.[a-zA-Z0-9]{2,5}$/.test(cleanOrig) ? cleanOrig : `${cleanOrig}.${ext}`;
  }

  const base =
    String(doc.document_name || 'document')
      .trim()
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 72) || 'document';

  return /\.[a-zA-Z0-9]{2,5}$/.test(base) ? base : `${base}.${ext}`;
}

serve(async (req) => {
  const corsHeaders = buildCorsHeaders(req);
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const primaryBucket = Deno.env.get('DOCUMENTS_BUCKET') ?? 'customer-documents';
    const authHeader = req.headers.get('Authorization') ?? '';

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const documentId = String(body.document_id ?? '').trim();
    const requestDownload = Boolean(body.download);

    if (!documentId) {
      return new Response(JSON.stringify({ error: 'document_id is required.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const [{ data: doc, error: docErr }, { data: actorProfile }] = await Promise.all([
      admin
        .from('application_documents')
        .select('*')
        .eq('id', documentId)
        .maybeSingle(),
      admin
        .from('profiles')
        .select('role, is_active')
        .eq('id', userData.user.id)
        .maybeSingle(),
    ]);

    if (docErr || !doc) {
      return new Response(JSON.stringify({ error: 'Document not found.' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const rawStoragePath = String(doc.storage_path || doc.file_path || '').trim();
    if (!rawStoragePath || rawStoragePath.includes('..')) {
      return new Response(JSON.stringify({ error: 'Invalid document storage path.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const actorRole = String(actorProfile?.role ?? 'customer');
    const isActiveActor = actorProfile?.is_active !== false;
    const isAdmin = isActiveActor && ['admin', 'super_admin'].includes(actorRole);
    let isAuthorized = (doc.customer_id === userData.user.id && isActiveActor) || isAdmin;

    if (!isAuthorized && actorRole === 'staff' && isActiveActor) {
      if (doc.application_id) {
        const { data: appRow } = await admin
          .from('applications')
          .select('assigned_staff_id')
          .eq('id', doc.application_id)
          .maybeSingle();
        if (appRow?.assigned_staff_id === userData.user.id) {
          isAuthorized = true;
        }
      } else if (doc.verification_status === 'verified' && doc.is_reusable !== false) {
        const { data: assignedApp } = await admin
          .from('applications')
          .select('id')
          .eq('customer_id', doc.customer_id)
          .eq('assigned_staff_id', userData.user.id)
          .limit(1)
          .maybeSingle();
        if (assignedApp) {
          isAuthorized = true;
        }
      }
    }

    if (!isAuthorized) {
      return new Response(JSON.stringify({ error: 'Access denied to this document.' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const safeDownloadName = buildDownloadFilename(doc);
    const candidateBuckets = Array.from(
      new Set([primaryBucket, 'customer-documents', 'application-documents'])
    );

    let signedUrl: string | null = null;
    let lastErrorMessage: string | null = null;

    for (const bucketName of candidateBuckets) {
      const objectPath = normalizeBucketObjectPath(rawStoragePath, bucketName);
      if (!objectPath || objectPath.includes('..')) continue;
      const { data: signed, error: signErr } = await admin.storage
        .from(bucketName)
        .createSignedUrl(
          objectPath,
          300,
          requestDownload ? { download: safeDownloadName } : undefined
        );
      if (!signErr && signed?.signedUrl) {
        signedUrl = signed.signedUrl;
        break;
      }
      lastErrorMessage = signErr?.message ?? lastErrorMessage;
    }

    if (!signedUrl) {
      return new Response(
        JSON.stringify({ error: lastErrorMessage ?? 'Could not generate temporary link.' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        signed_url: signedUrl,
        expires_in: 300,
        filename: safeDownloadName,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unexpected server error.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
