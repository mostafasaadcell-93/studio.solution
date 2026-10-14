import * as ImageManipulator from 'expo-image-manipulator';
import { useQuery } from '@tanstack/react-query';

import { supabase } from './supabase';

export type Bucket = 'avatars' | 'portfolio' | 'verification' | 'chat';

/** Public URL for avatars/portfolio. Local design placeholders pass through. */
export function publicUrl(bucket: 'avatars' | 'portfolio', path: string | null | undefined): string | undefined {
  if (!path) return undefined;
  if (/^https?:\/\//.test(path)) return path;
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

/**
 * Resizes to max 2048px on the long edge (DATABASE.md), compresses to JPEG and
 * uploads to `${bucket}/${path}`. Returns the stored path and size.
 */
export async function uploadImage(bucket: Bucket, path: string, uri: string, maxEdge = 2048) {
  const resized = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: maxEdge } }], {
    compress: 0.82,
    format: ImageManipulator.SaveFormat.JPEG,
  }).catch(() => null);
  const finalUri = resized?.uri ?? uri;
  const buffer = await (await fetch(finalUri)).arrayBuffer();
  const { error } = await supabase.storage.from(bucket).upload(path, buffer, { contentType: 'image/jpeg', upsert: true });
  if (error) throw error;
  return { path, width: resized?.width ?? null, height: resized?.height ?? null };
}

/** Signed URL for private buckets (verification, chat). */
export function useSignedUrl(bucket: 'verification' | 'chat', path: string | null | undefined) {
  return useQuery({
    queryKey: ['signed', bucket, path],
    enabled: !!path,
    staleTime: 50_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path!, 60);
      if (error) throw error;
      const u = data.signedUrl;
      return u.startsWith('http') ? u : `${process.env.EXPO_PUBLIC_SUPABASE_URL}/storage/v1${u}`;
    },
  });
}

export function randomName(ext = 'jpg') {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
}
