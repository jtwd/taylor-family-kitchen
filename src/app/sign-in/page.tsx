import Image from "next/image";
import { Wheat } from "lucide-react";
import { SignInForm } from "./sign-in-form";
import supper from "./supper.webp";

export default async function SignInPage({ searchParams }: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const { error, next } = await searchParams;
  const destination = typeof next === "string" &&
    /^\/(?:recipes(?:\/(?:new|\d+(?:\/edit)?))?|week\/\d{4}-\d{2}-\d{2}|family|queue)$/.test(next) ? next : "/";
  return (
    <div className="sign-in">
      <div className="sign-in-photo">
        <Image src={supper} fill sizes="(min-width: 52rem) 50vw, 100vw" alt="" priority />
      </div>
      <section className="sign-in-form" aria-labelledby="title">
        <div className="sign-in-mark"><Wheat aria-hidden="true" />Devizes</div>
        <h1 id="title">Taylor Family <em>Kitchen</em></h1>
        <p className="intro">Sign in with your family email address to see the weekly menu and recipes.</p>
        {error && <p className="notice error" role="alert">This sign-in link didn’t work. Request a new one below.</p>}
        <SignInForm allowPreview={process.env.MAGIC_LINK_DEV_PREVIEW === "true"} destination={destination} />
      </section>
    </div>
  );
}
