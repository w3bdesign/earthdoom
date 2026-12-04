"use client";

import { Show, SignUp, UserButton } from "@clerk/nextjs";

/**
 * Renders the Register component that displays a form for users to sign up.
 *
 * @return {JSX.Element} The JSX element representing the Register component.
 */
const Register = () => {
  return (
    <>
      <Show when="signed-out">
        <SignUp
          path="/register"
          routing="path"
          fallbackRedirectUrl="/addUser"
        />
      </Show>
      <Show when="signed-in">
        <UserButton />
      </Show>
    </>
  );
};

export default Register;
