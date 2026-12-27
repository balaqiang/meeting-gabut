import { NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase.js'
import { guestName } from '@/src/shared.js'

const safeInt = (v, max = 100000) => {
  const n = Math.floor(Number(v) || 0)
  return Math.max(0, Math.min(max, n))
}

// Dipanggil HANYA saat sesi berakhir (keluar room / tutup tab).
export async function POST(req) {
  try {
    const body = await req.json()
    const playerId = String(body?.playerId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)
    const sessionId = typeof body?.sessionId === 'string' ? body.sessionId.slice(0, 64) : null
    if (!playerId) {
      return NextResponse.json({ error: 'playerId wajib diisi.' }, { status: 400 })
    }

    const scoreDelta = safeInt(body?.scoreDelta, 5000)
    const hits = safeInt(body?.hits, 500)
    const emotes = safeInt(body?.emotes, 500)
    const durationSec = safeInt(body?.durationSec, 86400)
    const name = guestName(body?.name)

    const supabase = getSupabaseAdmin()
    if (!supabase) {
      return NextResponse.json({ supabaseEnabled: false, saved: false })
    }

    const { data: existing } = await supabase
      .from('players')
      .select('score, hits, emotes, play_seconds, name')
      .eq('id', playerId)
      .maybeSingle()

    const now = new Date().toISOString()
    const patch = {
      id: playerId,
      name: name || existing?.name || 'Tamu',
      score: (existing?.score || 0) + scoreDelta,
      hits: (existing?.hits || 0) + hits,
      emotes: (existing?.emotes || 0) + emotes,
      play_seconds: (existing?.play_seconds || 0) + durationSec,
      updated_at: now
    }
    if (Number.isInteger(body?.color)) patch.color = body.color
    if (Number.isInteger(body?.hair)) patch.hair = body.hair
    if (Number.isInteger(body?.acc)) patch.acc = body.acc
    if (Number.isInteger(body?.tone)) patch.tone = body.tone

    const { data: player, error } = await supabase
      .from('players')
      .upsert(patch, { onConflict: 'id' })
      .select('id, name, score, hits, emotes, play_seconds')
      .single()

    if (error) {
      console.error('Supabase end upsert failed:', error.message)
      return NextResponse.json({ supabaseEnabled: true, error: 'Gagal menyimpan skor.' }, { status: 500 })
    }

    if (sessionId) {
      await supabase
        .from('sessions')
        .update({ score_delta: scoreDelta, hits, emotes, duration_sec: durationSec, ended_at: now })
        .eq('id', sessionId)
        .eq('player_id', playerId)
    }

    return NextResponse.json({ supabaseEnabled: true, saved: true, player })
  } catch (err) {
    console.error('POST /api/session/end error:', err)
    return NextResponse.json({ error: 'Permintaan tidak valid.' }, { status: 400 })
  }
}
