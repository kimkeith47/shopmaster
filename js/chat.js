/* =====================================
   SHOPMASTER — TEAM CHAT
===================================== */

(() => {
  const member = window.ShopMasterApp?.member;
  const api = window.ShopMasterApi;
  const messagesElement = document.getElementById("chat-messages");
  const statusElement = document.getElementById("chat-status");
  const roomsElement = document.getElementById("chat-rooms");
  const form = document.getElementById("chat-form");
  const input = document.getElementById("chat-message");
  const sendButton = document.getElementById("chat-send");

  if (!member) {
    location.href = "login.html";
    return;
  }

  const rooms = [
    { id: "shop", label: "Shop Chat", description: "Admin and all active employees." }
  ];

  if (member.role === "employee") {
    rooms.push({
      id: "employees",
      label: "Employees Only",
      description: "A private group chat for active employees."
    });
  }

  const homePage = member.role === "admin"
    ? "dashboard.html"
    : "employee-dashboard.html";
  const teamPage = member.role === "admin"
    ? "employees.html"
    : "employee-profile.html";
  let activeRoom = rooms[0].id;
  let latestMessageIds = "";
  let polling = false;

  const navigation = document.getElementById("chat-navigation");
  const links = [
    { href: homePage, icon: "⌂", label: "Home" },
    { href: "chat.html", icon: "☷", label: "Chat", active: true },
    {
      href: teamPage,
      icon: member.role === "admin" ? "♙" : "◎",
      label: member.role === "admin" ? "Team" : "Profile"
    }
  ];

  for (const link of links) {
    const anchor = document.createElement("a");
    anchor.href = link.href;
    if (link.active) anchor.classList.add("active");
    anchor.append(document.createTextNode(link.icon));
    const label = document.createElement("span");
    label.textContent = link.label;
    anchor.append(label);
    navigation.append(anchor);
  }

  function renderRooms() {
    roomsElement.replaceChildren();

    for (const room of rooms) {
      const button = document.createElement("button");
      button.className = "chat-room-button";
      button.type = "button";
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", String(room.id === activeRoom));
      button.textContent = room.label;
      button.addEventListener("click", () => {
        if (activeRoom === room.id) return;
        activeRoom = room.id;
        latestMessageIds = "";
        renderRooms();
        loadMessages();
      });
      roomsElement.append(button);
    }

    const active = rooms.find(room => room.id === activeRoom);
    document.getElementById("chat-room-description").textContent =
      active.description;
  }

  function formatTime(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit"
    });
  }

  function renderMessages(messages) {
    const ordered = [...messages].reverse();
    const ids = ordered.map(message => message.$id).join("|");
    if (ids === latestMessageIds) return;

    const atBottom =
      messagesElement.scrollHeight - messagesElement.scrollTop -
      messagesElement.clientHeight < 48;
    latestMessageIds = ids;
    messagesElement.replaceChildren();

    if (!ordered.length) {
      const empty = document.createElement("p");
      empty.className = "chat-empty muted";
      empty.textContent = "No messages yet. Start the conversation.";
      messagesElement.append(empty);
      return;
    }

    for (const message of ordered) {
      const item = document.createElement("article");
      item.className = "chat-message";
      if (message.senderUserId === member.userId) {
        item.classList.add("chat-message-own");
      }

      const meta = document.createElement("div");
      meta.className = "chat-message-meta";
      const author = document.createElement("strong");
      author.textContent = message.senderName || "Shop member";
      const role = document.createElement("span");
      role.textContent = message.senderRole === "admin" ? "Admin" : "Employee";
      const time = document.createElement("time");
      time.dateTime = message.$createdAt || "";
      time.textContent = formatTime(message.$createdAt);
      meta.append(author, role, time);

      const content = document.createElement("p");
      content.className = "chat-message-content";
      content.textContent = message.message;
      item.append(meta, content);
      messagesElement.append(item);
    }

    if (atBottom) messagesElement.scrollTop = messagesElement.scrollHeight;
  }

  async function loadMessages() {
    if (polling || document.hidden) return;
    polling = true;
    const room = activeRoom;
    try {
      const result = await api.execute("getChatMessages", { room });
      if (room === activeRoom) {
        renderMessages(result.messages || []);
        statusElement.textContent = "";
      }
    } catch (error) {
      if (room === activeRoom) {
        statusElement.textContent = error.message || "Could not load messages.";
      }
    } finally {
      polling = false;
      if (room !== activeRoom) loadMessages();
    }
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const message = input.value.trim();
    if (!message || sendButton.disabled) return;

    sendButton.disabled = true;
    statusElement.textContent = "Sending…";
    try {
      await api.execute("sendChatMessage", {
        room: activeRoom,
        message
      });
      input.value = "";
      await loadMessages();
      input.focus();
    } catch (error) {
      statusElement.textContent = error.message || "Could not send message.";
    } finally {
      sendButton.disabled = false;
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) loadMessages();
  });

  renderRooms();
  loadMessages();
  window.setInterval(loadMessages, 10000);
})();
