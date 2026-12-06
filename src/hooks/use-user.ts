import { getRouteApi } from "@tanstack/react-router";

const authenticated = getRouteApi("/_authenticated");

/** The signed-in user, available on every page behind sign-in. */
export function useUser() {
  return authenticated.useRouteContext().user;
}
