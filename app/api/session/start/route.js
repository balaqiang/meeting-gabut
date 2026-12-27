import { NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase.js'
import { guestName, validVenue } from '@/src/shared.js'

// Dipanggil HANYA saat pemain masuk/mulai sesi di room.
export async function POST(req) {
  try {
    const body = await req.json()
    const playerId = String(body?.playerId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)
    const roomCode = String(body?.roomCode || '').replace(/[^A-Z0-9]/g, '').slice(0, 6)
    const venue = validVenue(body?.venue)
    const name = guestName(body?.name) || 'Tamu'
    if (!playerId || !roomCode) {
      return NextResponse.json({ error: 'playerId dan roomCode wajib diisi.' }, { status: 400 })
    }

    const supabase = getSupabaseAdmin()
    if (!supabase) {
      return NextResponse.json({
        supabaseEnabled: false,
        sessionId: null,
        player: { id: playerId, name, score: 0, hits: 0, emotes: 0, sessions_count: 1 }
      })
    }

    const { data: existing } = await supabase
      .from('players')
      .select('id, name, color, hair, acc, tone, score, hits, emotes, sessions_count, play_seconds')
      .eq('id', playerId)
      .maybeSingle()

    const now = new Date().toISOString()
    const nextSessions = (existing?.sessions_count || 0) + 1
    const record = {
      id: playerId,
      name: existing?.name || name,
      color: Number.isInteger(body?.color) ? body.color : (existing?.color ?? 0),
      hair: Number.isInteger(body?.hair) ? body.hair : (existing?.hair ?? 0),
      acc: Number.isInteger(body?.acc) ? body.acc : (existing?.acc ?? 0),
      tone: Number.isInteger(body?.tone) ? body.tone : (existing?.tone ?? 0),
      sessions_count: nextSessions,
      last_room: roomCode,
      updated_at: now
    }

    const { data: player, error: upsertErr } = await supabase
      .from('players')
      .upsert(record, { onConflict: 'id' })
      .select('id, name, color, hair, acc, tone, score, hits, emotes, sessions_count, play_seconds')
      .single()

    if (upsertErr) {
      console.error('Supabase start upsert failed:', upsertErr.message)
      return NextResponse.json({ supabaseEnabled: true, error: 'Gagal menyimpan akun.' }, { status: 500 })
    }

    let { data: session, error: sessErr } = await supabase
      .from('sessions')
      .insert({ player_id: playerId, room_code: roomCode, venue, started_at: now })
      .select('id')
      .single()

    if (sessErr && /venue/i.test(sessErr.message || '')) {
      const retry = await supabase
        .from('sessions')
        .insert({ player_id: playerId, room_code: roomCode, started_at: now })
        .select('id')
        .single()
      session = retry.data
    }

    return NextResponse.json({
      supabaseEnabled: true,
      sessionId: session?.id || null,
      player
    })
  } catch (err) {
    console.error('POST /api/session/start error:', err)
    return NextResponse.json({ error: 'Permintaan tidak valid.' }, { status: 400 })
  }
}
