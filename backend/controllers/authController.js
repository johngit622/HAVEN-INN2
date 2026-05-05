const { USERS_FILE } = require("../config/dataFiles");
const { readJson, writeJson, ensureArray } = require("../models/jsonStore");
const { isAdminEmail } = require("../middleware/adminAuth");

async function register(req, res) {
  try {
    const { email, password, confirmPassword } = req.body || {};

    const normalizedEmail = String(email || "")
      .trim()
      .toLowerCase();
    const normalizedPassword = String(password || "");
    const normalizedConfirmPassword = String(confirmPassword || "");

    if (!normalizedEmail || !normalizedPassword || !normalizedConfirmPassword) {
      return res
        .status(400)
        .json({ error: "Email, password, and confirm password are required" });
    }

    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      return res.status(400).json({ error: "Invalid email format" });
    }

    if (normalizedPassword.length < 6) {
      return res
        .status(400)
        .json({ error: "Password must be at least 6 characters" });
    }

    if (normalizedPassword !== normalizedConfirmPassword) {
      return res.status(400).json({ error: "Passwords do not match" });
    }

    const rawUsers = await readJson(USERS_FILE).catch(() => []);
    const users = ensureArray(rawUsers);

    const exists = users.some(
      (u) =>
        String(u.email || "")
          .trim()
          .toLowerCase() === normalizedEmail,
    );

    if (exists) {
      return res.status(409).json({ error: "User already exists" });
    }

    const newUser = {
      email: normalizedEmail,
      password: normalizedPassword,
      createdAt: new Date().toISOString(),
    };

    users.push(newUser);
    await writeJson(USERS_FILE, users);

    return res.json({
      success: true,
      user: { email: newUser.email, isAdmin: isAdminEmail(newUser.email) },
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to register user" });
  }
}

async function login(req, res) {
  try {
    const { email, password } = req.body || {};

    const normalizedEmail = String(email || "")
      .trim()
      .toLowerCase();
    const normalizedPassword = String(password || "");

    if (!normalizedEmail || !normalizedPassword) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    const rawUsers = await readJson(USERS_FILE).catch(() => []);
    const users = ensureArray(rawUsers);

    const user = users.find(
      (u) =>
        String(u.email || "")
          .trim()
          .toLowerCase() === normalizedEmail,
    );

    if (!user || String(user.password || "") !== normalizedPassword) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    return res.json({
      success: true,
      user: { email: user.email, isAdmin: isAdminEmail(user.email) },
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to login" });
  }
}

function adminStatus(req, res) {
  const email = String(req.query.email || req.headers["x-user-email"] || "")
    .trim()
    .toLowerCase();

  if (!email) {
    return res.status(400).json({ error: "Email is required" });
  }

  return res.json({
    success: true,
    email,
    isAdmin: isAdminEmail(email),
  });
}

async function forgotPassword(req, res) {
  try {
    const { email, newPassword, confirmPassword } = req.body || {};

    const normalizedEmail = String(email || "")
      .trim()
      .toLowerCase();
    const normalizedNewPassword = String(newPassword || "");
    const normalizedConfirmPassword = String(confirmPassword || "");

    if (!normalizedEmail || !normalizedNewPassword || !normalizedConfirmPassword) {
      return res.status(400).json({
        error: "Email, new password, and confirm password are required",
      });
    }

    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      return res.status(400).json({ error: "Invalid email format" });
    }

    if (normalizedNewPassword.length < 6) {
      return res
        .status(400)
        .json({ error: "Password must be at least 6 characters" });
    }

    if (normalizedNewPassword !== normalizedConfirmPassword) {
      return res.status(400).json({ error: "Passwords do not match" });
    }

    const rawUsers = await readJson(USERS_FILE).catch(() => []);
    const users = ensureArray(rawUsers);

    const userIndex = users.findIndex(
      (u) =>
        String(u.email || "")
          .trim()
          .toLowerCase() === normalizedEmail,
    );

    if (userIndex === -1) {
      return res.status(404).json({ error: "User not found" });
    }

    users[userIndex] = {
      ...users[userIndex],
      password: normalizedNewPassword,
      updatedAt: new Date().toISOString(),
    };

    await writeJson(USERS_FILE, users);

    return res.json({
      success: true,
      message:
        "Password reset successful. Please login with your new password.",
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to reset password" });
  }
}

module.exports = {
  register,
  login,
  adminStatus,
  forgotPassword,
};
