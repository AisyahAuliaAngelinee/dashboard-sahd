export const dynamic = "force-dynamic";
import "@/app/portal.css";
import Link from "next/link";
import { ShieldCheck, HeartPulse } from "lucide-react";
import { redirect } from "next/navigation";
import { demoAllowed } from "@/lib/supabase/server";
import { currentMember } from "@/server/auth/member";
import LoginForm from "@/components/auth/login-form";
import LoginGallery from "@/components/auth/login-gallery";
export const metadata = { title: "Login | SAHD Operations" };
export default async function LoginPage() {
	// The login form must still open when the database is unavailable.
	const member = await currentMember().catch(() => null);
	if (member) redirect("/dashboard");
	return (
		<div className="portal login-shell">
			<aside className="login-story">
				<LoginGallery />
				<Link href="/" className="login-brand">
					<span className="login-brand-logo">
						<img src="/sahd-logo.webp" alt="SAHD" />
					</span>
					<span>
						<b>SAHD</b>
						<small>Medical Portal</small>
					</span>
				</Link>
				<div className="login-story-copy">
					<span className="login-eyebrow">CARE BEYOND DUTY</span>
					<h1>
						Every call. <br />
						Every story. <br />
						<em>One team.</em>
					</h1>
					<p>
						A shared space for the people who care, respond, and keep San
						Andreas moving.
					</p>
					<span className="login-team">
						<HeartPulse size={20} /> Medical Service & Fire Department
					</span>
				</div>
				<div className="login-story-footer">
					<span>Executive Roleplay · San Andreas</span>
					<span className="login-photo-indicator">On duty. Together.</span>
				</div>
			</aside>
			<main className="login-form">
				<LoginForm allowDemo={demoAllowed()} />
				<div className="login-security">
					<ShieldCheck size={15} />
					<span>Secure Discord sign-in · SAHD members</span>
				</div>
				<p className="login-copyright">
					SAHD Operations Portal © {new Date().getFullYear()}
				</p>
			</main>
		</div>
	);
}
