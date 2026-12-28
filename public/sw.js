self.onpush = (e) =>
  e.waitUntil(
    self.registration.showNotification("CartCircle", {
      body: "Your circle has an update.",
    }),
  );
self.onnotificationclick = (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow("/"));
};
