// Single source of truth for navigation labels and routes. The app sidebar
// (AppShell) and the chat page's top bar (Navbar) render from these models;
// each component attaches its own icons by route. There is no standalone
// "Panel" anywhere: multi-persona chat is "Group Chat", and the 1:1 view is
// simply "Chat" (it is not only Lynch anymore).

export const DIRECTORY_LINK = { to: "/", label: "Experts" };
export const CHAT_LINK = { to: "/chat", label: "Chat" };
export const GROUP_CHAT_LINK = { to: "/group-chat", label: "Group Chat" };
export const DASHBOARD_LINK = { to: "/dashboard", label: "Stock Dashboard" };
export const CLUSTERS_LINK = { to: "/long-short", label: "Clusters" };

// App sidebar entries below the Experts persona list.
export const SHELL_LINKS = [GROUP_CHAT_LINK, DASHBOARD_LINK, CLUSTERS_LINK];

// Full-screen chat page top bar.
export const NAVBAR_LINKS = [DIRECTORY_LINK, CHAT_LINK, GROUP_CHAT_LINK, DASHBOARD_LINK, CLUSTERS_LINK];
