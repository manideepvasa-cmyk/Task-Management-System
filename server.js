const express = require('express');
const mongoose = require('mongoose');
require('dotenv').config();
const cors = require('cors');
const { google } = require('googleapis');

const Task = require('./models/Task');
const Team = require('./models/Team');

const app = express();

// Gmail API setup
const oauth2Client = new google.auth.OAuth2(
  process.env.CLIENT_ID,
  process.env.CLIENT_SECRET,
  'urn:ietf:wg:oauth:2.0:oob'
);
oauth2Client.setCredentials({
  refresh_token: process.env.REFRESH_TOKEN
});
const gmail = google.gmail({ version: 'v1', auth: oauth2Client });

// Email sending function
async function sendEmail(to, subject, html) {
  try {
    const message = [
      'To: ' + to,
      'Subject: ' + subject,
      'Content-Type: text/html; charset=utf-8',
      '',
      html
    ].join('\n');

    const encodedMessage = Buffer.from(message).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');

    await gmail.users.messages.send({
      userId: 'me',
      resource: {
        raw: encodedMessage
      }
    });
    console.log('Email sent to:', to);
  } catch (error) {
    console.error('Error sending email:', error);
  }
}

// Get team member email by name
async function getTeamEmail(name) {
  try {
    const member = await Team.findOne({ name });
    return member ? member.email : null;
  } catch (error) {
    console.error('Error finding team member:', error);
    return null;
  }
}

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.log('MongoDB connection error:', err));

// Routes
app.get('/', (req, res) => {
  res.sendFile(__dirname + '/public/index.html');
});

app.get('/portal', (req, res) => {
  res.sendFile(__dirname + '/public/portal.html');
});

// Task routes
app.get('/api/tasks', async (req, res) => {
  try {
    const tasks = await Task.find();
    res.json(tasks);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/tasks', async (req, res) => {
  try {
    const task = new Task(req.body);
    task.history = [{ action: 'Task created', date: new Date() }];
    await task.save();

    // Send email if task is assigned
    if (task.assignedTo) {
      const email = await getTeamEmail(task.assignedTo);
      if (email) {
        const html = `
          <html>
          <body style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background-color: #f8f9fa; padding: 20px; border-radius: 10px;">
              <h2 style="color: #333; margin-bottom: 20px;">New Task Assigned</h2>
              <p style="font-size: 16px; line-height: 1.5;">Hello <strong>${task.assignedTo}</strong>,</p>
              <p style="font-size: 16px; line-height: 1.5;">You have been assigned a new task:</p>
              <div style="background-color: white; padding: 15px; border-radius: 5px; margin: 20px 0;">
                <h3 style="margin-top: 0; color: #007bff;">${task.title}</h3>
                <p><strong>Description:</strong> ${task.description || 'No description provided'}</p>
                <p><strong>Priority:</strong> <span style="text-transform: capitalize;">${task.priority}</span></p>
                <p><strong>Due Date:</strong> ${task.dueDate ? new Date(task.dueDate).toLocaleDateString() : 'No due date'}</p>
                <p><strong>Billable Hours:</strong> ${task.billableHours || 0}</p>
              </div>
              <p style="font-size: 16px; line-height: 1.5;">Please log in to the <a href="http://localhost:3000/portal" style="color: #007bff;">Team Portal</a> to view and update your tasks.</p>
              <p style="font-size: 14px; color: #666;">Best regards,<br>Task Management System</p>
            </div>
          </body>
          </html>
        `;
        await sendEmail(email, `New Task Assigned: ${task.title}`, html);
      }
    }

    res.json(task);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/tasks/:id', async (req, res) => {
  try {
    const oldTask = await Task.findById(req.params.id);
    const task = await Task.findByIdAndUpdate(req.params.id, req.body, { new: true });

    // Send completion email if status changed to done
    if (oldTask && oldTask.status !== 'done' && task.status === 'done' && task.assignedTo) {
      const email = await getTeamEmail(task.assignedTo);
      if (email) {
        const html = `
          <html>
          <body style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background-color: #d4edda; padding: 20px; border-radius: 10px; border-left: 5px solid #28a745;">
              <h2 style="color: #155724; margin-bottom: 20px;">Task Completed! 🎉</h2>
              <p style="font-size: 16px; line-height: 1.5;">Congratulations <strong>${task.assignedTo}</strong>,</p>
              <p style="font-size: 16px; line-height: 1.5;">You have successfully completed the task:</p>
              <div style="background-color: white; padding: 15px; border-radius: 5px; margin: 20px 0;">
                <h3 style="margin-top: 0; color: #28a745;">${task.title}</h3>
                <p><strong>Description:</strong> ${task.description || 'No description provided'}</p>
                <p><strong>Completed On:</strong> ${new Date().toLocaleDateString()}</p>
                <p><strong>Billable Hours:</strong> ${task.billableHours || 0}</p>
              </div>
              <p style="font-size: 16px; line-height: 1.5;">Great job! Keep up the excellent work.</p>
              <p style="font-size: 14px; color: #666;">Best regards,<br>Task Management System</p>
            </div>
          </body>
          </html>
        `;
        await sendEmail(email, `Task Completed: ${task.title}`, html);
      }
    }

    // Add history entry for status change
    if (oldTask.status !== task.status) {
      task.history = task.history || [];
      task.history.push({ action: `Status changed to ${task.status}`, date: new Date() });
      await task.save(); // Save again with history
    }

    res.json(task);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/tasks/:id', async (req, res) => {
  try {
    await Task.findByIdAndDelete(req.params.id);
    res.json({ message: 'Task deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Team routes
app.get('/api/team', async (req, res) => {
  try {
    const team = await Team.find();
    res.json(team);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/team', async (req, res) => {
  try {
    const teamMember = new Team(req.body);
    await teamMember.save();
    res.json(teamMember);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/team/:id', async (req, res) => {
  try {
    const teamMember = await Team.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json(teamMember);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/team/:id', async (req, res) => {
  try {
    await Team.findByIdAndDelete(req.params.id);
    res.json({ message: 'Team member deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
// Check for approaching deadlines
async function checkDeadlines() {
  try {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const startOfTomorrow = new Date(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate());
    const endOfTomorrow = new Date(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate(), 23, 59, 59, 999);

    const tasks = await Task.find({
      dueDate: { $gte: startOfTomorrow, $lte: endOfTomorrow },
      status: { $ne: 'done' }
    });

    for (const task of tasks) {
      if (task.assignedTo) {
        const email = await getTeamEmail(task.assignedTo);
        if (email) {
          const html = `
            <html>
            <body style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
              <div style="background-color: #fff3cd; padding: 20px; border-radius: 10px; border-left: 5px solid #ffc107;">
                <h2 style="color: #856404; margin-bottom: 20px;">Task Deadline Approaching ⏰</h2>
                <p style="font-size: 16px; line-height: 1.5;">Hello <strong>${task.assignedTo}</strong>,</p>
                <p style="font-size: 16px; line-height: 1.5;">This is a reminder that the following task is due tomorrow:</p>
                <div style="background-color: white; padding: 15px; border-radius: 5px; margin: 20px 0;">
                  <h3 style="margin-top: 0; color: #ffc107;">${task.title}</h3>
                  <p><strong>Description:</strong> ${task.description || 'No description provided'}</p>
                  <p><strong>Priority:</strong> <span style="text-transform: capitalize;">${task.priority}</span></p>
                  <p><strong>Due Date:</strong> ${new Date(task.dueDate).toLocaleDateString()}</p>
                  <p><strong>Status:</strong> <span style="text-transform: capitalize;">${task.status}</span></p>
                </div>
                <p style="font-size: 16px; line-height: 1.5;">Please ensure this task is completed on time. Log in to the <a href="http://localhost:3000/portal" style="color: #856404;">Team Portal</a> to update its status.</p>
                <p style="font-size: 14px; color: #666;">Best regards,<br>Task Management System</p>
              </div>
            </body>
            </html>
          `;
          await sendEmail(email, `Deadline Reminder: ${task.title}`, html);
        }
      }
    }
  } catch (error) {
    console.error('Error checking deadlines:', error);
  }
}

// Run deadline check daily (every 24 hours)
setInterval(checkDeadlines, 24 * 60 * 60 * 1000);

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});