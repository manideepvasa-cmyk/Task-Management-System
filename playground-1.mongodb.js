// Sample data for Task Management System

// Switch to the database
use('taskmanagement');

// Insert sample team members
db.team.insertMany([
  {
    name: "John Doe",
    email: "john@example.com",
    role: "Developer",
    phone: "123-456-7890",
    active: true
  },
  {
    name: "Jane Smith",
    email: "jane@example.com",
    role: "Designer",
    phone: "123-456-7891",
    active: true
  },
  {
    name: "Bob Johnson",
    email: "bob@example.com",
    role: "Manager",
    phone: "123-456-7892",
    active: true
  }
]);

// Insert sample tasks
db.tasks.insertMany([
  {
    title: "Design new landing page",
    description: "Create a modern landing page for the client website",
    assignedTo: "Jane Smith",
    status: "in-progress",
    priority: "high",
    dueDate: new Date("2024-04-01"),
    clientName: "ABC Corp",
    billableHours: 20,
    comments: [],
    history: []
  },
  {
    title: "Implement user authentication",
    description: "Add login and registration functionality",
    assignedTo: "John Doe",
    status: "pending",
    priority: "medium",
    dueDate: new Date("2024-03-30"),
    clientName: "XYZ Ltd",
    billableHours: 15,
    comments: [],
    history: []
  },
  {
    title: "Database optimization",
    description: "Optimize database queries for better performance",
    assignedTo: "John Doe",
    status: "done",
    priority: "low",
    dueDate: new Date("2024-03-25"),
    clientName: "DEF Inc",
    billableHours: 10,
    comments: [],
    history: []
  }
]);