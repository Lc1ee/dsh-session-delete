/**
 * dsh-session-delete — 会话/工作区右键菜单「删除会话 / 归档全部会话 / 删除全部会话」（Client 半）
 *
 * 形态：dsh.client web bundle（__ModuleLoader__ 模块）。
 *
 * 机制（0.2.0 起）：
 *   - 用官方 `contextMenus` 服务注册菜单贡献（target: "session" / "workspace"），
 *     菜单项由 DSH 自己渲染，不再克隆 DOM、不再读 React fiber；
 *   - 操作经同源 fetch POST /dsh-session-delete/{delete,delete-all,archive-all}
 *     调 Host 半（见 index.js）；确认与结果仍用插件自带的模态框。
 *
 * 目标值形状（DSH 0.2.2）：
 *   session   → { sessionId, displayTitle }
 *   workspace → { workspaceId, path, displayTitle }
 *
 * 注册 id 必须与组合行 name 完全一致：'dsh-session-delete'。
 */
window.__ModuleLoader__.load({
	id: "dsh-session-delete",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;

		function apply(ctx) {
			if (typeof document === "undefined" || document.body === null) return;

			/* ---- 样式：自挂 <style data-plugin="dsh-session-delete">，随插件卸载移除 ---- */
			var styleTag = document.createElement("style");
			styleTag.setAttribute("data-plugin", "dsh-session-delete");
			styleTag.textContent = [
				".sesdel-overlay{position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;}",
				".sesdel-modal{min-width:340px;max-width:460px;background:var(--dsw-alias-button-elevated-fill,#fff);color:var(--dsw-alias-label-primary,#1a1a1a);border:1px solid var(--dsw-alias-border-l,rgba(0,0,0,.08));border-radius:12px;padding:20px;box-shadow:0 12px 40px rgba(0,0,0,.28);}",
				".sesdel-title{font-size:16px;font-weight:600;margin:0 0 8px;}",
				".sesdel-body{font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary,#555);margin:0;white-space:pre-wrap;word-break:break-all;}",
				".sesdel-error{font-size:12px;line-height:18px;color:var(--dsw-alias-state-error-primary,#d92d20);margin:8px 0 0;white-space:pre-wrap;}",
				".sesdel-footer{display:flex;justify-content:flex-end;gap:8px;margin-top:18px;}",
				".sesdel-btn{min-width:76px;height:30px;padding:0 12px;border-radius:8px;font-size:13px;cursor:pointer;border:1px solid var(--dsw-alias-border-l,rgba(9,9,11,.2));background:transparent;color:inherit;}",
				".sesdel-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.05));}",
				".sesdel-btn-primary{background:var(--dsw-alias-state-business-primary,#2f6fed);border-color:transparent;color:var(--dsw-alias-label-primary-inverted,#fff);}",
				".sesdel-btn-primary.sesdel-danger{background:var(--dsw-alias-state-error-primary,#d92d20);}",
				".sesdel-btn-primary:disabled{opacity:.55;cursor:default;}"
			].join("\n");
			document.head.appendChild(styleTag);

			/* ---- 语言（跟随 GUI locale；默认中文） ---- */
			var lang = "zh";
			try {
				var raw = ctx !== null && ctx !== undefined && ctx.locale !== null && ctx.locale !== undefined
					? (ctx.locale.current !== null && ctx.locale.current !== undefined ? ctx.locale.current : ctx.locale.lang)
					: undefined;
				var lid = typeof raw === "string" ? raw : "";
				if (lid.toLowerCase().indexOf("en") === 0) lang = "en";
			} catch (e) {}

			var DICT = {
				zh: {
					deleteSession: "删除会话", archiveAll: "归档全部会话", deleteAll: "删除全部会话",
					delTitle: "删除会话",
					delBody: function (t) { return "将永久删除会话“" + t + "”的全部本地记录（含日志文件），不可恢复。"; },
					archTitle: "归档全部会话",
					archBody: function (l, n) { return "将归档工作区“" + l + "”下未归档的 " + n + " 个会话。归档的会话不再显示，但记录保留。"; },
					archBody0: function (l) { return "将归档工作区“" + l + "”下全部未归档的会话。归档的会话不再显示，但记录保留。"; },
					delAllTitle: "删除全部会话",
					delAllBody: function (l, n) { return "将永久删除工作区“" + l + "”下全部 " + n + " 个会话（含已归档）的本地记录，不可恢复。正在运行的会话将被跳过。"; },
					delAllBody0: function (l) { return "将永久删除工作区“" + l + "”下全部会话（含已归档）的本地记录，不可恢复。正在运行的会话将被跳过。"; },
					cancel: "取消", ok: "好的", busy: "处理中…",
					errLive: "该会话正在本进程中运行或已被打开，无法删除。请重启 DSH 后再删除。",
					errMissing: "未找到该会话的持久化记录（可能从未写入磁盘）。",
					errSandbox: "沙箱拒绝了删除操作。",
					errRm: "删除会话文件失败。",
					errNetwork: "请求失败（服务不可达）。",
					errUnknown: "操作失败。",
					archResult: function (n, f) { return "已归档 " + n + " 个会话。" + (f > 0 ? "失败 " + f + " 个。" : ""); },
					delAllResult: function (d, lv, f) { return "已删除 " + d + " 个" + (lv > 0 ? "，跳过运行中 " + lv + " 个" : "") + (f > 0 ? "，失败 " + f + " 个" : "") + "。"; }
				},
				en: {
					deleteSession: "Delete Session", archiveAll: "Archive All Sessions", deleteAll: "Delete All Sessions",
					delTitle: "Delete session",
					delBody: function (t) { return "Permanently delete all local records (including the log file) of session “" + t + "”. This cannot be undone."; },
					archTitle: "Archive all sessions",
					archBody: function (l, n) { return "Archive " + n + " unarchived sessions in workspace “" + l + "”. Archived sessions are hidden but kept."; },
					archBody0: function (l) { return "Archive all unarchived sessions in workspace “" + l + "”. Archived sessions are hidden but kept."; },
					delAllTitle: "Delete all sessions",
					delAllBody: function (l, n) { return "Permanently delete all " + n + " sessions (archived included) in workspace “" + l + "”. Running sessions are skipped. This cannot be undone."; },
					delAllBody0: function (l) { return "Permanently delete all sessions (archived included) in workspace “" + l + "”. Running sessions are skipped. This cannot be undone."; },
					cancel: "Cancel", ok: "OK", busy: "Working…",
					errLive: "This session is live in the current process and cannot be deleted. Restart DSH first.",
					errMissing: "No persisted record found for this session.",
					errSandbox: "The sandbox denied the deletion.",
					errRm: "Failed to remove session files.",
					errNetwork: "Request failed (service unreachable).",
					errUnknown: "Operation failed.",
					archResult: function (n, f) { return "Archived " + n + " session(s)." + (f > 0 ? " Failed: " + f + "." : ""); },
					delAllResult: function (d, lv, f) { return "Deleted " + d + "." + (lv > 0 ? " Skipped running: " + lv + "." : "") + (f > 0 ? " Failed: " + f + "." : ""); }
				}
			};
			var L = DICT[lang];

			var openModalClose = null;

			/* ---- Host 半通信：同源 fetch ---- */
			async function callApi(path, body) {
				var r;
				try {
					r = await fetch(path, {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify(body)
					});
				} catch (e) {
					return null;
				}
				try {
					return await r.json();
				} catch (e) {
					return null;
				}
			}

			function errorText(res) {
				if (res === null || res === undefined) return L.errNetwork;
				if (res.code === "live") return L.errLive;
				if (res.code === "missing") return L.errMissing;
				if (res.code === "sandbox-denied") return L.errSandbox;
				if (res.code === "rm-failed") return L.errRm;
				if (res.code === "unknown-workspace") return L.errUnknown;
				if (res.code === "archive-failed" || res.code === "unknown-session") return L.errMissing;
				return L.errUnknown + (res.detail ? "（" + res.detail + "）" : "");
			}

			function workspaceCounts(workspaceId) {
				try {
					var ws = ctx.get("workspaces");
					if (ws === undefined || ws.list === undefined || typeof ws.list.getSnapshot !== "function") return null;
					var snap = ws.list.getSnapshot();
					var item = snap !== null && snap !== undefined && Array.isArray(snap.items)
						? snap.items.find(function (w) { return w.workspaceId === workspaceId; })
						: undefined;
					if (item === undefined || !Array.isArray(item.sessionIds)) return null;
					var archived = new Set(Array.isArray(snap.archivedSessionIds) ? snap.archivedSessionIds : []);
					var unarchived = 0;
					for (var i = 0; i < item.sessionIds.length; i++) {
						if (!archived.has(item.sessionIds[i])) unarchived += 1;
					}
					return { total: item.sessionIds.length, unarchived: unarchived };
				} catch (e) {
					return null;
				}
			}

			function openConfirm(cfg) {
				if (openModalClose !== null) openModalClose();
				var overlay = document.createElement("div");
				overlay.className = "sesdel-overlay";
				var modal = document.createElement("div");
				modal.className = "sesdel-modal";
				modal.setAttribute("role", "dialog");
				modal.setAttribute("aria-modal", "true");
				var title = document.createElement("div");
				title.className = "sesdel-title";
				title.textContent = cfg.title;
				var body = document.createElement("div");
				body.className = "sesdel-body";
				body.textContent = cfg.body;
				var err = document.createElement("div");
				err.className = "sesdel-error";
				err.setAttribute("role", "alert");
				var footer = document.createElement("div");
				footer.className = "sesdel-footer";
				var btnCancel = document.createElement("button");
				btnCancel.type = "button";
				btnCancel.className = "sesdel-btn";
				btnCancel.textContent = L.cancel;
				var btnOk = document.createElement("button");
				btnOk.type = "button";
				btnOk.className = "sesdel-btn sesdel-btn-primary" + (cfg.danger ? " sesdel-danger" : "");
				btnOk.textContent = cfg.confirm;
				footer.appendChild(btnCancel);
				footer.appendChild(btnOk);
				modal.appendChild(title);
				modal.appendChild(body);
				modal.appendChild(err);
				modal.appendChild(footer);
				overlay.appendChild(modal);
				function close() {
					document.removeEventListener("keydown", onKey);
					if (overlay.parentNode !== null) overlay.parentNode.removeChild(overlay);
					if (openModalClose === close) openModalClose = null;
				}
				function onKey(e) {
					if (e.key === "Escape") close();
				}
				overlay.addEventListener("click", function (e) {
					if (e.target === overlay) close();
				});
				document.addEventListener("keydown", onKey);
				btnCancel.addEventListener("click", close);
				btnOk.addEventListener("click", async function () {
					btnOk.disabled = true;
					btnOk.textContent = L.busy;
					err.textContent = "";
					try {
						var outcome = await cfg.run();
						if (typeof outcome === "string" && outcome !== "") {
							err.textContent = outcome;
							btnOk.disabled = false;
							btnOk.textContent = cfg.confirm;
							return;
						}
						if (outcome !== null && typeof outcome === "object" && typeof outcome.done === "string") {
							body.textContent = outcome.done;
							while (footer.firstChild !== null) footer.removeChild(footer.firstChild);
							var okBtn = document.createElement("button");
							okBtn.type = "button";
							okBtn.className = "sesdel-btn sesdel-btn-primary";
							okBtn.textContent = L.ok;
							okBtn.addEventListener("click", close);
							footer.appendChild(okBtn);
							okBtn.focus();
							return;
						}
						close();
					} catch (e2) {
						err.textContent = e2 !== null && e2 !== undefined && e2.message ? String(e2.message) : String(e2);
						btnOk.disabled = false;
						btnOk.textContent = cfg.confirm;
					}
				});
				openModalClose = close;
				document.body.appendChild(overlay);
				btnOk.focus();
			}

			function confirmDeleteSession(value) {
				var id = value !== null && value !== undefined ? value.sessionId : undefined;
				if (typeof id !== "string" || id === "") return;
				var title = typeof value.displayTitle === "string" && value.displayTitle !== "" ? value.displayTitle : id;
				openConfirm({
					title: L.delTitle,
					body: L.delBody(title),
					confirm: L.deleteSession,
					danger: true,
					run: async function () {
						var res = await callApi("/dsh-session-delete/delete", { sessionId: id });
						if (res === null || res === undefined || !res.ok) return errorText(res);
						return { done: "" };
					}
				});
			}

			function confirmArchiveAll(value) {
				var wid = value !== null && value !== undefined ? value.workspaceId : undefined;
				if (typeof wid !== "string" || wid === "") return;
				var label = typeof value.displayTitle === "string" && value.displayTitle !== "" ? value.displayTitle : wid;
				var c = workspaceCounts(wid);
				openConfirm({
					title: L.archTitle,
					body: c === null || c.unarchived === 0 ? L.archBody0(label) : L.archBody(label, c.unarchived),
					confirm: L.archiveAll,
					danger: false,
					run: async function () {
						var res = await callApi("/dsh-session-delete/archive-all", { workspaceId: wid });
						if (res === null || res === undefined || !res.ok) return errorText(res);
						return { done: L.archResult(res.archived, (res.failed || []).length) };
					}
				});
			}

			function confirmDeleteAll(value) {
				var wid = value !== null && value !== undefined ? value.workspaceId : undefined;
				if (typeof wid !== "string" || wid === "") return;
				var label = typeof value.displayTitle === "string" && value.displayTitle !== "" ? value.displayTitle : wid;
				var c = workspaceCounts(wid);
				openConfirm({
					title: L.delAllTitle,
					body: c === null || c.total === 0 ? L.delAllBody0(label) : L.delAllBody(label, c.total),
					confirm: L.deleteAll,
					danger: true,
					run: async function () {
						var res = await callApi("/dsh-session-delete/delete-all", { workspaceId: wid });
						if (res === null || res === undefined || !res.ok) return errorText(res);
						return { done: L.delAllResult(res.deleted, res.live, (res.failed || []).length) };
					}
				});
			}

			/* ---- 菜单贡献：官方 contextMenus（DSH 0.2.2+） ---- */
			ctx.effect(function () {
				return ctx.contextMenus.register({
					id: "dsh-session-delete.delete",
					target: "session",
					order: 500,
					resolve: function (value) {
						if (value === null || value === undefined || typeof value.sessionId !== "string" || value.sessionId === "") {
							return [];
						}
						return [{
							id: "dsh-session-delete.delete",
							label: L.deleteSession,
							danger: true,
							separatorBefore: true,
							run: function () { confirmDeleteSession(value); }
						}];
					}
				});
			}, "dsh-session-delete session menu");

			ctx.effect(function () {
				return ctx.contextMenus.register({
					id: "dsh-session-delete.workspace",
					target: "workspace",
					order: 500,
					resolve: function (value) {
						if (value === null || value === undefined || typeof value.workspaceId !== "string" || value.workspaceId === "") {
							return [];
						}
						return [
							{
								id: "dsh-session-delete.archive-all",
								label: L.archiveAll,
								run: function () { confirmArchiveAll(value); }
							},
							{
								id: "dsh-session-delete.delete-all",
								label: L.deleteAll,
								danger: true,
								separatorBefore: true,
								run: function () { confirmDeleteAll(value); }
							}
						];
					}
				});
			}, "dsh-session-delete workspace menu");

			ctx.effect(function () {
				return function () {
					if (openModalClose !== null) openModalClose();
					if (styleTag.parentNode !== null) styleTag.parentNode.removeChild(styleTag);
				};
			}, "dsh-session-delete client cleanup");

			console.log("[dsh-session-delete] client ready, lang=" + lang);
		}

		exports.inject = ["contextMenus"];
		exports.apply = apply;
		return module.exports;
	}
});
