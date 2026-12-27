import { NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase.js'

export async function GET() {
  const supabase = getSupabaseAdmin()
  if (!supabase) {
    return NextResponse.json({ supabaseEnabled: false, players: [] })
  }
  const { data, error } = await supabase
    .from('players')
    .select('id, name, color, score, hits, emotes, sessions_count, play_seconds')
    .order('score', { ascending: false })
    .limit(10)

  if (error) {
    console.error('GET /api/leaderboard error:', error.message)
    return NextResponse.json({ supabaseEnabled: true, players: [], error: 'Gagal memuat skor.' }, { status: 500 })
  }
  return NextResponse.json({ supabaseEnabled: true, players: data || [] })
}
