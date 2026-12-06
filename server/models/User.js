import mongoose from "mongoose";
import bcrypt from "bcryptjs";

/**
 * User Schema definition for Debugify.
 * Includes profile details as per the UI template.
 */
const UserSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, "Please add a name"],
  },
  email: {
    type: String,
    required: [true, "Please add an email"],
    unique: true,
    match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Please add a valid email"],
    lowercase: true,
    trim: true,
  },
  password: {
    type: String,
    required: [true, "Please add a password"],
    minlength: 6,
    select: false, // Don't return password by default
  },
  mobile: {
    type: String,
    default: "",
  },
  location: {
    type: String,
    default: "USA",
  },
  avatar: {
    type: String,
    default: "https://api.dicebear.com/7.x/avataaars/svg?seed=Debugify",
  },
  plan: {
    type: String,
    enum: ["Free", "Pro", "Enterprise"],
    default: "Free",
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Hash passwords with bcrypt before saving. The plaintext is never selected by default.
UserSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Compare user entered password with hashed password in database
UserSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

export default mongoose.model("User", UserSchema);
