/**
 * Cloudflare Pages Function: /api/progress
 * Handles cross-device Anki SM-2 progress sync backed by Cloudflare D1 (binding: env.DB).
 */

const JSON_HEADERS = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};

export async function onRequestGet(context) {
  const { env } = context;
  if (!env.DB) {
    return new Response(
      JSON.stringify({ ok: false, error: "D1 binding 'DB' not configured" }),
      { status: 503, headers: JSON_HEADERS }
    );
  }

  try {
    const { results: cards } = await env.DB.prepare(
      `SELECT card_id, module, topic, state, ease_factor, interval_days,
              repetitions, lapses, due_date, last_reviewed, updated_at
       FROM card_progress`
    ).all();

    const { results: stats } = await env.DB.prepare(
      `SELECT COUNT(*) as total_reviews,
              SUM(CASE WHEN date(reviewed_at) = date('now') THEN 1 ELSE 0 END) as today_reviews
       FROM review_logs`
    ).all();

    return new Response(
      JSON.stringify({
        ok: true,
        cards: cards || [],
        stats: stats?.[0] || { total_reviews: 0, today_reviews: 0 },
      }),
      { status: 200, headers: JSON_HEADERS }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: err.message }),
      { status: 500, headers: JSON_HEADERS }
    );
  }
}

export async function onRequestPost(context) {
  const { env, request } = context;
  if (!env.DB) {
    return new Response(
      JSON.stringify({ ok: false, error: "D1 binding 'DB' not configured" }),
      { status: 503, headers: JSON_HEADERS }
    );
  }

  try {
    const body = await request.json();
    const items = Array.isArray(body.cards) ? body.cards : body.card ? [body.card] : [];
    const log = body.log || null;

    if (items.length === 0 && !log) {
      return new Response(
        JSON.stringify({ ok: false, error: "No card or log payload provided" }),
        { status: 400, headers: JSON_HEADERS }
      );
    }

    const stmts = [];
    for (const c of items) {
      stmts.push(
        env.DB.prepare(
          `INSERT INTO card_progress (
            card_id, module, topic, state, ease_factor, interval_days,
            repetitions, lapses, due_date, last_reviewed, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(card_id) DO UPDATE SET
            state = excluded.state,
            ease_factor = excluded.ease_factor,
            interval_days = excluded.interval_days,
            repetitions = excluded.repetitions,
            lapses = excluded.lapses,
            due_date = excluded.due_date,
            last_reviewed = excluded.last_reviewed,
            updated_at = excluded.updated_at
          WHERE excluded.updated_at >= card_progress.updated_at`
        ).bind(
          c.card_id,
          c.module,
          c.topic,
          c.state,
          c.ease_factor,
          c.interval_days,
          c.repetitions,
          c.lapses,
          c.due_date,
          c.last_reviewed || null,
          c.updated_at
        )
      );
    }

    if (log) {
      stmts.push(
        env.DB.prepare(
          `INSERT INTO review_logs (card_id, module, rating, prev_interval, new_interval, reviewed_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        ).bind(
          log.card_id,
          log.module,
          log.rating,
          log.prev_interval,
          log.new_interval,
          log.reviewed_at
        )
      );
    }

    await env.DB.batch(stmts);
    return new Response(JSON.stringify({ ok: true, synced: items.length }), {
      status: 200,
      headers: JSON_HEADERS,
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: err.message }),
      { status: 500, headers: JSON_HEADERS }
    );
  }
}
