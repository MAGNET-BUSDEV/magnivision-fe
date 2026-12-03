// Cross-camera report route per use case: the ones with a custom page, else the generic /reports/<useCase>.
// Kept apart from the registry so menus and tabs can use it without loading the use case components.
export const CUSTOM_REPORTS: Record<string, string> = {
  vehicle_gate: "/vehicles",
  cashier_presence: "/cashier",
  restaurant_counter: "/restaurant",
  restaurant_table: "/restaurant",
  horse_riding: "/rides",
};

export const reportHref = (useCaseId: string) => CUSTOM_REPORTS[useCaseId] ?? `/reports/${encodeURIComponent(useCaseId)}`;
