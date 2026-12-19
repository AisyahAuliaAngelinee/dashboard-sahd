"use client";
import { useEffect, useRef, useState } from "react";
import {
	Plus,
	ChevronDown,
	HeartPulse,
	Flame,
	ArrowUpRight,
	LockKeyhole,
	Menu,
	X,
} from "lucide-react";
import Link from "next/link";
import Gallery from "./gallery";
import PublicConsultationHub from "./consultation/public-hub";
import { ConsultationTrigger } from "./consultation/consultation-launcher";
export function SiteHeader() {
	const [menu, setMenu] = useState(false);
	const [language, setLanguage] = useState("en");
	useEffect(() => {
		const sync = () => {
			try {
				setLanguage(localStorage.getItem("sahd-language") || "en");
			} catch {}
		};
		sync();
		window.addEventListener("sahd-public-language", sync);
		window.addEventListener("storage", sync);
		return () => {
			window.removeEventListener("sahd-public-language", sync);
			window.removeEventListener("storage", sync);
		};
	}, []);
	const t = (en: string, id: string) => (language === "id" ? id : en);
	const divisionMenu = useRef<HTMLDetailsElement>(null);
	return (
		<>
			{" "}
			<div className="topbar">
				<span>
					<span className="status-dot" /> HERE FOR YOU. AROUND THE CLOCK.
				</span>
				<span>
					LOS SANTOS & SANDY SHORES <Plus size={11} />
				</span>
			</div>
			<header>
				<a
					className="brand"
					href="/"
					aria-label="Executive Medical Center Home">
					<span className="brand-logo">
						<img src="/sahd-logo.webp" alt="SAHD logo" />
					</span>
					<span>
						EXECUTIVE<small>RP MEDICAL CENTER</small>
					</span>
				</a>
				<nav id="public-navigation" className={menu ? "open" : ""}>
					{[
						["Home", "home"],
						["Facilities", "facility"],

						["Locations", "locations"],
					].map(([label, id]) => (
						<a onClick={() => setMenu(false)} key={id} href={"/#" + id}>
							{label}
						</a>
					))}
					<details
						className="division-menu"
						onBlur={(e) => {
							if (!e.currentTarget.contains(e.relatedTarget as Node))
								e.currentTarget.open = false;
						}}
						onKeyDown={(e) => {
							if (e.key === "Escape") {
								e.currentTarget.open = false;
								e.currentTarget.querySelector("summary")?.focus();
							}
						}}>
						<summary>
							{t("Services", "Layanan")} <ChevronDown size={13} />
						</summary>
						<div
							className="division-dropdown"
							onClick={(e) => {
								setMenu(false);
								const details = e.currentTarget.closest("details");
								if (details) details.open = false;
							}}>
							<a href="/#services">
								{t("Our services", "Jasa yang ditawarkan")}
							</a>
							<ConsultationTrigger>
								{t("Consultation", "Konsultasi")}
							</ConsultationTrigger>
							<a href="/#doctors">{t("Doctors", "Dokter")}</a>
						</div>
					</details>
					<div className="mobile-nav-actions">
						<a href="/#locations" onClick={() => setMenu(false)}>
							Visit Us <ArrowUpRight size={16} />
						</a>
					</div>
					<details
						className="division-menu"
						ref={divisionMenu}
						onBlur={(e) => {
							if (!e.currentTarget.contains(e.relatedTarget as Node))
								e.currentTarget.open = false;
						}}
						onKeyDown={(e) => {
							if (e.key === "Escape") {
								e.currentTarget.open = false;
								e.currentTarget.querySelector("summary")?.focus();
							}
						}}>
						<summary>
							Divisions <ChevronDown size={13} />
						</summary>
						<div className="division-dropdown">
							<a
								href="/medical-service"
								onClick={() => {
									setMenu(false);
									if (divisionMenu.current) divisionMenu.current.open = false;
								}}>
								<HeartPulse size={17} />
								<span>
									Medical Service<small>Medical care & treatment</small>
								</span>
							</a>
							<a
								href="/fire-department"
								onClick={() => {
									setMenu(false);
									if (divisionMenu.current) divisionMenu.current.open = false;
								}}>
								<Flame size={17} />
								<span>
									Fire Department<small>Fire response & rescue</small>
								</span>
							</a>
						</div>
					</details>
				</nav>
				<div className="site-header-actions">
					<a className="nav-cta" href="/#locations">
						Visit Us <ArrowUpRight size={16} />
					</a>
				</div>
				<button
					className="menu-toggle"
					onClick={() => setMenu(!menu)}
					aria-label="Toggle navigation"
					aria-expanded={menu}
					aria-controls="public-navigation">
					{menu ? <X /> : <Menu />}
				</button>
			</header>
			<PublicConsultationHub />
		</>
	);
}
export function SiteFooter() {
	return (
		<footer>
			<a className="brand" href="/">
				<span className="brand-logo">
					<img src="/sahd-logo.webp" alt="SAHD logo" />
				</span>
				<span>
					EXECUTIVE<small>RP MEDICAL CENTER</small>
				</span>
			</a>
			<p>
				© {new Date().getFullYear()} Anton Epson, MD. All rights reserved.
				<span>Fictional medical center for GTA Roleplay.</span>
			</p>
			<div className="footer-links" aria-label="More pages">
				<Gallery />
				<a href="/pendulus-x-sahd">Pendulus X SAHD</a>
				{/* Staff entry kept low-key in the footer so public visitors are not drawn to it. */}
				<Link className="footer-portal" href="/login">
					<LockKeyhole size={11} aria-hidden="true" /> Staff Portal
				</Link>
			</div>
			<span className="footer-sign">
				DEDICATED TO LIFE. <Plus size={13} />
			</span>
		</footer>
	);
}
