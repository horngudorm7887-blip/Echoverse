import { it, expect } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
it('migrates PostgreSQL and enforces user isolation and atomic playlist writes', async () => {
  const pg = new PGlite()
  try {
    const a = crypto.randomUUID(),
      b = crypto.randomUUID(),
      unlisted = crypto.randomUUID()
    const id = crypto.randomUUID(),
      list = crypto.randomUUID()
    await pg.exec(`create schema auth;create role anon;create role authenticated;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid')::uuid$$;
 grant usage on schema auth to authenticated;
 insert into auth.users values ('${a}'),('${b}'),('${unlisted}');`)
    for (const f of readdirSync('supabase/migrations').sort())
      await pg.exec(readFileSync('supabase/migrations/' + f, 'utf8'))
    await pg.exec(
      `insert into profiles(user_id,display_name) values ('${a}','A'),('${b}','B');set role authenticated;`,
    )
    const use = (uid: string) => pg.exec(`set test.uid='${uid}'`)
    const save = () =>
      pg.query('select save_song($1::jsonb)', [
        JSON.stringify({
          id,
          title: 'First',
          artist: 'Me',
          album: 'My album',
          genre: 'Pop',
          lyrics: '',
          art_key: '',
          duration: 222,
          bytes: 300,
          file_hash: 'a'.repeat(64),
        }),
      ])
    await use(unlisted)
    await expect(save()).rejects.toThrow()
    await expect(
      pg.exec(`insert into profiles(user_id,display_name) values('${unlisted}','X')`),
    ).rejects.toThrow()
    await use(a)
    await save()
    await save()
    await pg.exec(`select save_playlist('${list}','Listen','',array['${id}']::uuid[])`)
    await expect(
      pg.exec(`select save_playlist('${list}','Listen','',array['${id}','${id}']::uuid[])`),
    ).rejects.toThrow()
    expect((await pg.query('select * from playlist_tracks')).rows).toHaveLength(1)
    await use(b)
    expect((await pg.query('select * from tracks')).rows).toHaveLength(0)
    await expect(save()).rejects.toThrow()
    await expect(
      pg.exec(`insert into favorites(user_id,track_id) values('${b}','${id}')`),
    ).rejects.toThrow()
    await pg.exec('delete from tracks')
    await use(a)
    expect((await pg.query('select * from tracks')).rows).toHaveLength(1)
    await expect(pg.exec(`update tracks set user_id='${b}'`)).rejects.toThrow()
    await pg.exec('delete from tracks')
    expect((await pg.query('select * from playlist_tracks')).rows).toHaveLength(0)
    await pg.exec('set role anon')
    await expect(pg.query('select * from tracks')).rejects.toThrow()
  } finally {
    await pg.close()
  }
}, 30000)
