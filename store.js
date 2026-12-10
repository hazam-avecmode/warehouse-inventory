// Small data layer over Supabase: one table per collection, each row {id, data jsonb, updated_at}.
// Changes to an existing row are conditional on its updated_at, so two phones saving the same
// item at once can't silently overwrite each other: the loser re-reads the row and tries again.
window.makeStore = function (sb) {
  const all = async (name, cols) => {
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from(name).select(cols).order("id").range(from, from + 999);
      if (error) throw error;
      rows.push(...data);
      if (data.length < 1000) break;
    }
    return rows;
  };
  return {
    collection(name) {
      const q = { desc: false, lim: 0 };
      const api = {
        orderBy(_f, dir) { q.desc = dir === "desc"; return api; },
        limit(n) { q.lim = n; return api; },
        // Every row with its data, for backups.
        async all() { return (await all(name, "id,data")).map(r => ({ id: r.id, ...r.data })); },
        // Adds rows whose id isn't there yet and leaves existing rows alone. Returns how many were sent.
        async insertMissing(rows) {
          for (let i = 0; i < rows.length; i += 500) {
            const chunk = rows.slice(i, i + 500).map(({ id, ...data }) => ({ id, data, updated_at: new Date().toISOString() }));
            const { error } = await sb.from(name).upsert(chunk, { onConflict: "id", ignoreDuplicates: true });
            if (error) throw error;
          }
        },
        doc(id) {
          return {
            // The row as it is in the database now, with its version, or null if it doesn't exist.
            async get() {
              const { data, error } = await sb.from(name).select("data,updated_at").eq("id", id).maybeSingle();
              if (error) throw error;
              return data ? { data: data.data, ver: data.updated_at } : null;
            },
            // set(data) overwrites. set(data, {ver}) only writes if the row is still at version ver
            // (ver null: only if the row doesn't exist yet) and returns false when it wasn't.
            async set(data, opt) {
              // A new version is always later than the one it replaces, even if this phone's clock is behind.
              const prev = opt && opt.ver ? Date.parse(opt.ver) : NaN;
              const updated_at = new Date(isFinite(prev) ? Math.max(Date.now(), prev + 1) : Date.now()).toISOString();
              if (opt && opt.ver !== undefined) {
                if (opt.ver === null) {
                  const { error } = await sb.from(name).insert({ id, data, updated_at });
                  if (error) { if (error.code === "23505") return false; throw error; }
                  return true;
                }
                const { data: rows, error } = await sb.from(name).update({ data, updated_at }).eq("id", id).eq("updated_at", opt.ver).select("id");
                if (error) throw error;
                return rows.length > 0;
              }
              const { error } = await sb.from(name).upsert({ id, data, updated_at });
              if (error) throw error;
              return true;
            },
            async delete() {
              const { error } = await sb.from(name).delete().eq("id", id);
              if (error) throw error;
            },
          };
        },
        onSnapshot(cb, err) {
          let t;
          const load = async () => {
            try {
              let rows = [];
              if (q.lim) {
                const { data, error } = await sb.from(name).select("id,data").order("updated_at", { ascending: !q.desc }).limit(q.lim);
                if (error) throw error;
                rows = data;
              } else {
                rows = await all(name, "id,data");
              }
              cb({ docs: rows.map(r => ({ id: r.id, data: () => r.data })) });
            } catch (e) { if (err) err(e); }
          };
          load();
          sb.channel("live-" + name)
            .on("postgres_changes", { event: "*", schema: "public", table: name }, () => { clearTimeout(t); t = setTimeout(load, 300); })
            .subscribe();
          document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
          return () => {};
        },
      };
      return api;
    },
  };
};
