"use client";

import { UserButton, SignUp, SignedIn, SignedOut } from "@clerk/nextjs";

/**
 * Renders the Register component that displays a form for users to sign up.
 *
 * @return {JSX.Element} The JSX element representing the Register component.
 */
const Register = () => {
  return (
    <>
      <SignedOut>
        <SignUp path="/register" routing="path" fallbackRedirectUrl="/addUser" />
      </SignedOut>
      <SignedIn>
        <UserButton />
      </SignedIn>
    </>
  );
};

export default Register;
