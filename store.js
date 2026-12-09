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
                for (let from = 0; ; from += 1000) {
                  const { data, error } = await sb.from(name).select("id,data").order("id").range(from, from + 999);
                  if (error) throw error;
                  rows.push(...data);
                  if (data.length < 1000) break;
                }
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
