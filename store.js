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
            // Each row carries a revision number (data._rev). fn(current data or null) returns the new data, or undefined to cancel.
            // create:false never makes a missing row. If others keep saving first, it gives up with err.busy instead of overwriting.
            async tx(fn, opt = {}) {
              for (let i = 0; i < 8; i++) {
                const { data: r, error } = await sb.from(name).select("data").eq("id", id).maybeSingle();
                if (error) throw error;
                const cur = r ? { ...r.data } : null, rev = cur && cur._rev != null ? String(cur._rev) : null;
                if (cur) delete cur._rev;
                const nd = fn(cur);
                if (nd === undefined) return undefined;
                const out = { ...nd, _rev: (+rev || 0) + 1 }, now = new Date().toISOString();
                if (!r) {
                  if (opt.create === false) return undefined;
                  const { error: e2 } = await sb.from(name).insert({ id, data: out, updated_at: now });
                  if (!e2) return nd;
                  if (e2.code === "23505") {
                    if (/items_tag_unique/.test((e2.message || "") + (e2.details || ""))) { const err = new Error("That tag is already used"); err.tagTaken = true; throw err; }
                    continue; // someone created this id first: read again
                  }
                  throw e2;
                }
                let u = sb.from(name).update({ data: out, updated_at: now }).eq("id", id);
                u = rev == null ? u.is("data->>_rev", null) : u.eq("data->>_rev", rev);
                const { data: done, error: e3 } = await u.select("id");
                if (e3) throw e3;
                if (done && done.length) return nd;
                await new Promise(res => setTimeout(res, 60 + Math.random() * 250 * (i + 1)));
              }
              const err = new Error("Someone else kept saving the same thing. Nothing was overwritten. Try again.");
              err.busy = true;
              throw err;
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
        async rowsWhere(field, val) { // [{id, data}] of rows whose data[field] equals val
          const { data, error } = await sb.from(name).select("id,data").eq("data->>" + field, val);
          if (error) throw error;
          return data;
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
              cb({ docs: rows.map(r => ({ id: r.id, data: () => { const x = { ...r.data }; delete x._rev; return x; } })) }); // _rev is only for safe saves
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
