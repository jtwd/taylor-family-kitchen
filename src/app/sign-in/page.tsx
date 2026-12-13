import { SignInForm } from "@/components/widgets";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  return (
    <main className="signin">
      <div style={{ padding: "18vh 20px 24px", color: "#8c3416" }}>
        <p className="kicker">Devizes</p>
        <p className="display" style={{ fontSize: "1.2rem", margin: 0 }}>
          James, Carla and Edward
        </p>
      </div>
      <div className="signin-panel">
        <h1>Taylor meals</h1>
        <p className="muted">Sign in with the email James has allowed. There is no password.</p>
        {params.error ? <p className="error">That sign-in link didn't work. Ask for a new one.</p> : null}
        <SignInForm allowPreview={process.env.MAGIC_LINK_DEV_PREVIEW === "true"} />
      </div>
    </main>
  );
}
