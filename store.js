// Small data layer over Supabase: one table per collection, each row {id, data jsonb, updated_at}.
window.makeStore = function (sb) {
  return {
    collection(name) {
      const q = { desc: false, lim: 0 };
      const api = {
        orderBy(_f, dir) { q.desc = dir === "desc"; return api; },
        limit(n) { q.lim = n; return api; },
        doc(id) {
          return {
            async set(data) {
              const { error } = await sb.from(name).upsert({ id, data, updated_at: new Date().toISOString() });
              if (error) throw error;
            },
            // Read the newest row, let fn build the new data from it, and write it only if nobody else saved in between.
            // fn(current data or null) returns the new data, or undefined to cancel. create:false never makes a missing row.
            async tx(fn, opt = {}) {
              for (let i = 0; i < 6; i++) {
                const { data: r, error } = await sb.from(name).select("data,updated_at").eq("id", id).maybeSingle();
                if (error) throw error;
                const nd = fn(r ? r.data : null);
                if (nd === undefined) return undefined;
                const now = new Date().toISOString();
                if (!r) {
                  if (opt.create === false) return undefined;
                  const { error: e2 } = await sb.from(name).insert({ id, data: nd, updated_at: now });
                  if (!e2) return nd;
                  if (e2.code === "23505") continue; // someone created it first: read again
                  throw e2;
                }
                const { data: u, error: e3 } = await sb.from(name).update({ data: nd, updated_at: now }).eq("id", id).eq("updated_at", r.updated_at).select("id");
                if (e3) throw e3;
                if (u && u.length) return nd;
                await new Promise(res => setTimeout(res, 80 + Math.random() * 200));
              }
              // Still clashing after several tries: merge onto the newest copy and write it anyway, so the save is never lost.
              const { data: r, error } = await sb.from(name).select("data,updated_at").eq("id", id).maybeSingle();
              if (error) throw error;
              if (!r && opt.create === false) return undefined;
              const nd = fn(r ? r.data : null);
              if (nd === undefined) return undefined;
              const { error: e4 } = await sb.from(name).upsert({ id, data: nd, updated_at: new Date().toISOString() });
              if (e4) throw e4;
              return nd;
            },
            async delete() {
              const { error } = await sb.from(name).delete().eq("id", id);
              if (error) throw error;
            },
          };
        },
        async idsWhere(field, val) {
          const { data, error } = await sb.from(name).select("id").eq("data->>" + field, val);
          if (error) throw error;
          return data.map(r => r.id);
        },
        onSnapshot(cb, err) {
          let t, seq = 0;
          const load = async () => {
            const my = ++seq; // a slower, older load must not replace a newer one
            try {
              let rows = [];
              if (q.lim) {
                const { data, error } = await sb.from(name).select("id,data").order("updated_at", { ascending: !q.desc }).limit(q.lim);
                if (error) throw error;
                rows = data;
              } else {
                for (let from = 0; ; from += 1000) {
                  const { data, error } = await sb.from(name).select("id,data").order("id").range(from, from + 999);
                  if (error) throw error;
                  rows.push(...data);
                  if (data.length < 1000) break;
                }
              }
              if (my !== seq) return;
              cb({ docs: rows.map(r => ({ id: r.id, data: () => r.data })) });
            } catch (e) { if (my === seq && err) err(e); }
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
