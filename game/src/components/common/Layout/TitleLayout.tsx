import type { ReactNode } from "react";

/** Adds nothing to the page: for route layouts that only set the page title. */
const TitleLayout = ({ children }: { children: ReactNode }) => children;

export default TitleLayout;
