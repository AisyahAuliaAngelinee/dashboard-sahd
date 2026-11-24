"use client";
import { useFeedbackState } from "@/components/runtime/feedback-toast";
import { permissions } from "@/lib/access-policy";
import { LocalizedView } from "@/components/portal/localized-view";

import { PageTitle } from "./preferences";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, ArrowRight } from "lucide-react";
import { usePortal } from "./provider";
import { parseCaseResult, type CaseResult } from "@/lib/case-assistant";
import { translateUiText } from "@/lib/ui-language";
import { usePreferences } from "./preferences";
export default function CaseAssistant() {
	const { language } = usePreferences();
	const router = useRouter();
	const { profile } = usePortal();
	const storageKey = `sahd-case-assistant:${profile.id}`;
	const [loadedKey, setLoadedKey] = useState("");
	const [caseText, setCaseText] = useState(""),
		[result, setResult] = useState<CaseResult>(),
		[source, setSource] = useState(""),
		[resultLanguage, setResultLanguage] = useState("en"),
		[busy, setBusy] = useState(false),
		[translating, setTranslating] = useState(false),
		[translations, setTranslations] = useState<
			Partial<Record<"id" | "en", CaseResult>>
		>({}),
		[retry, setRetry] = useState(0),
		[message, setMessage] = useFeedbackState("", "notice");
	useEffect(() => {
		setCaseText("");
		setResult(undefined);
		setSource("");
		setTranslations({});
		try {
			const raw = sessionStorage.getItem(storageKey);
			if (raw) {
				const saved = JSON.parse(raw);
				if (typeof saved.caseText === "string") setCaseText(saved.caseText);
				if (typeof saved.source === "string") setSource(saved.source);
				setResultLanguage(saved.language === "id" ? "id" : "en");
				for (const lang of ["id", "en"] as const) {
					if (saved.translations?.[lang]) {
						const translated = parseCaseResult(
							JSON.stringify(saved.translations[lang]),
						);
						setTranslations((t) => ({ ...t, [lang]: translated }));
					}
				}
				if (saved.result)
					setResult(parseCaseResult(JSON.stringify(saved.result)));
			}
		} catch {
			setMessage("Draft tersimpan tidak dapat dimuat.");
		}
		setLoadedKey(storageKey);
	}, [storageKey]);
	useEffect(() => {
		if (loadedKey !== storageKey) return;
		try {
			sessionStorage.setItem(
				storageKey,
				JSON.stringify({
					caseText,
					source,
					result,
					translations,
					language: resultLanguage,
				}),
			);
		} catch {
			setMessage("Draft tidak dapat disimpan di browser.");
		}
	}, [
		caseText,
		source,
		result,
		translations,
		resultLanguage,
		loadedKey,
		storageKey,
	]);
	const displayed =
		resultLanguage === language ? result : translations[language];
	useEffect(() => {
		if (loadedKey !== storageKey || !result || displayed || busy) {
			setTranslating(false);
			return;
		}
		const controller = new AbortController();
		setTranslating(true);
		setMessage("");
		fetch("/api/case-assistant", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ translate: result, language }),
			signal: controller.signal,
		})
			.then(async (response) => {
				const data = await response.json();
				if (!response.ok) throw new Error(data.error);
				if (!controller.signal.aborted)
					setTranslations((cache) => ({
						...cache,
						[language]: parseCaseResult(JSON.stringify(data.result)),
					}));
			})
			.catch((error) => {
				if (!controller.signal.aborted)
					setMessage(
						error instanceof Error
							? error.message
							: "Terjemahan belum tersedia.",
					);
			})
			.finally(() => {
				if (!controller.signal.aborted) setTranslating(false);
			});
		return () => controller.abort();
	}, [loadedKey, storageKey, result, displayed, language, busy, retry]);
	async function generate() {
		if (caseText.trim().length < 10) {
			setMessage("Kasus harus berisi 10–2000 karakter.");
			document.getElementById("assistant-case")?.focus();
			return;
		}
		setBusy(true);
		setMessage("");
		try {
			const res = await fetch("/api/case-assistant", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ caseText, language }),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.error);
			setResult(parseCaseResult(JSON.stringify(data.result)));
			setTranslations({});
			setSource(caseText);
			setResultLanguage(language);
		} catch (e) {
			setMessage(e instanceof Error ? e.message : "Permintaan gagal.");
		} finally {
			setBusy(false);
		}
	}
	return (
		<LocalizedView>
			{
				<div className="case-assistant">
					<p className="label">MEDICAL SERVICE</p>
					<h1>
						<PageTitle>Case Assistant</PageTitle>
					</h1>
					<p className="muted mt-2">
						Susun skenario tindakan dan alur roleplay dengan Gemini.
					</p>
					<section className="panel mt-6">
						<label htmlFor="assistant-case">Kasus yang ditangani</label>
						<textarea
							id="assistant-case"
							maxLength={2000}
							disabled={busy}
							value={caseText}
							onChange={(e) => setCaseText(e.target.value)}
							placeholder="Contoh: patah tulang tibia kiri setelah kecelakaan RP…"
						/>
						<p className="muted text-xs">
							Hanya kasus fiktif GTA RP. TTV contoh merupakan simulasi; hasil
							perlu ditinjau sebelum masuk report.
						</p>
						<button
							className="report-primary assistant-generate mt-4"
							disabled={loadedKey !== storageKey || busy || translating}
							onClick={generate}>
							<Sparkles size={16} />
							{busy ? "Menyusun skenario…" : "Generate"}
						</button>
						<p role="status" className="muted mt-3">
							{message}
						</p>
					</section>
					{translating && <p role="status">Menerjemahkan hasil…</p>}
					{result && !displayed && !translating && (
						<button
							className="report-secondary"
							onClick={() => setRetry((r) => r + 1)}>
							Coba terjemahkan lagi
						</button>
					)}
					{displayed && (
						<>
							<section className="panel mt-6">
								<div className="assistant-result-heading">
									<h2>
										<span data-no-translate>{displayed.title}</span>
									</h2>
									<span className="badge">
										{displayed.category === "minor"
											? "Minor Surgery"
											: "Major Surgery"}
									</span>
								</div>
								<div className="report-actions mt-4">
									<button
										className="report-primary"
										disabled={!permissions(profile).medicalWrite}
										onClick={() => {
											try {
												sessionStorage.setItem(
													"sahd-assistant-transfer",
													JSON.stringify({
														caseText: source,
														result: displayed,
													}),
												);
												router.push("/reports/medical?assistant=1");
											} catch {
												setMessage("Browser tidak dapat menyimpan draft.");
											}
										}}>
										Copy to Surgery Report
										<ArrowRight size={16} />
									</button>
								</div>
							</section>
							<div className="assistant-results">
								{[
									[
										"Asumsi & informasi yang perlu dikonfirmasi",
										displayed.assumptions,
									],
									["Surgery instruments", displayed.instruments],
									["Follow up & discharge medicine", displayed.discharge],
									["Alur roleplay /me & /do", displayed.roleplay],
								].map(([title, items]) => (
									<section className="panel" key={title as string}>
										<h2>{title as string}</h2>
										<ul>
											{(items as string[]).map((v, i) => (
												<li key={i} data-no-translate>
													{v}
												</li>
											))}
										</ul>
									</section>
								))}
								{Object.entries(displayed.fields).map(([key, value]) => (
									<section className="panel" key={key}>
										<h2>{key}</h2>
										<p className="whitespace-pre-wrap text-sm mt-3">
											{value ? (
												<span data-no-translate>
													{key === "Type of Anesthesia"
														? translateUiText(
																value === "general" ? "General" : "Local",
																language,
															)
														: key.endsWith(" — GCS") && language === "id"
															? value
																	.replace(/^Eye:/, "Mata:")
																	.replace(
																		/— (Coma|Semi-coma)$/,
																		(_, label: string) =>
																			"— " + translateUiText(label, language),
																	)
															: value}
												</span>
											) : (
												"Belum tersedia"
											)}
										</p>
									</section>
								))}
							</div>
						</>
					)}
				</div>
			}
		</LocalizedView>
	);
}
