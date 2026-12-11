const restartCodes = new Set(["bad_oauth_state", "flow_state_expired", "flow_state_not_found", "flow_state_already_used"]);

export function needsOAuthRestart(code: string | null | undefined) {
  return typeof code === "string" && restartCodes.has(code);
}

export const oauthRestartMessage = "This Google sign-in attempt expired or is no longer valid. Select Continue with Google to start a new attempt.";
