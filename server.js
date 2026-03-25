const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();

const app = express();
const port = 3000;

// 中间件
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// 提供静态文件
app.use(express.static(__dirname));

// 根路径返回leave_system.html
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'leave_system.html'));
});

// 连接SQLite数据库
const db = new sqlite3.Database('./leave_system.db', (err) => {
    if (err) {
        console.error('连接数据库失败:', err.message);
    } else {
        console.log('成功连接到SQLite数据库');
        // 创建表
        createTables();
    }
});

// 创建表
function createTables() {
    // 请假表
    db.run(`
        CREATE TABLE IF NOT EXISTS leaves (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            class_name TEXT NOT NULL,
            name TEXT NOT NULL,
            date TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);
    
    // 签到表
    db.run(`
        CREATE TABLE IF NOT EXISTS checkins (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            class_name TEXT NOT NULL,
            name TEXT NOT NULL,
            date TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);
    
    // 密码表
    db.run(`
        CREATE TABLE IF NOT EXISTS passwords (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            class_name TEXT NOT NULL,
            name TEXT NOT NULL,
            password TEXT NOT NULL
        )
    `);
    
    // 反馈表
    db.run(`
        CREATE TABLE IF NOT EXISTS feedback (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            class_name TEXT NOT NULL,
            name TEXT NOT NULL,
            type TEXT NOT NULL,
            content TEXT NOT NULL,
            timestamp TEXT NOT NULL,
            status TEXT NOT NULL,
            reply TEXT
        )
    `);
    
    // 日志表
    db.run(`
        CREATE TABLE IF NOT EXISTS logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            type TEXT NOT NULL,
            time TEXT NOT NULL,
            user TEXT NOT NULL,
            ip TEXT NOT NULL,
            content TEXT NOT NULL
        )
    `);
}

// API路由
// 获取请假记录
app.post('/api/leaves/get', (req, res) => {
    const { class_name, name } = req.body;
    db.all('SELECT date FROM leaves WHERE class_name = ? AND name = ?', [class_name, name], (err, rows) => {
        if (err) {
            res.json({ leaves: [] });
        } else {
            const leaves = rows.map(row => row.date);
            res.json({ leaves });
        }
    });
});

// 添加请假记录
app.post('/api/leaves/add', (req, res) => {
    const { class_name, name, date } = req.body;
    db.run('INSERT INTO leaves (class_name, name, date) VALUES (?, ?, ?)', [class_name, name, date], (err) => {
        res.json({ success: !err });
    });
});

// 删除请假记录
app.post('/api/leaves/delete', (req, res) => {
    const { class_name, name, date } = req.body;
    db.run('DELETE FROM leaves WHERE class_name = ? AND name = ? AND date = ?', [class_name, name, date], (err) => {
        res.json({ success: !err });
    });
});

// 获取指定日期的请假记录
app.get('/api/leaves/date/:date', (req, res) => {
    const { date } = req.params;
    db.all('SELECT class_name, name FROM leaves WHERE date = ?', [date], (err, rows) => {
        if (err) {
            res.json({ leaves: [] });
        } else {
            res.json({ leaves: rows });
        }
    });
});

// 签到
app.post('/api/checkin/add', (req, res) => {
    const { class_name, name } = req.body;
    const date = new Date().toISOString().split('T')[0];
    db.run('INSERT INTO checkins (class_name, name, date) VALUES (?, ?, ?)', [class_name, name, date], (err) => {
        res.json({ success: !err });
    });
});

// 检查今天是否签到
app.post('/api/checkin/today', (req, res) => {
    const { class_name, name } = req.body;
    const date = new Date().toISOString().split('T')[0];
    db.get('SELECT * FROM checkins WHERE class_name = ? AND name = ? AND date = ?', [class_name, name, date], (err, row) => {
        res.json({ checkedIn: !!row });
    });
});

// 获取签到状态
app.post('/api/checkin/status', (req, res) => {
    const { class_name, name, date } = req.body;
    db.get('SELECT * FROM checkins WHERE class_name = ? AND name = ? AND date = ?', [class_name, name, date], (err, row) => {
        if (row) {
            res.json({ status: 'checked-in', text: '已签到' });
        } else {
            res.json({ status: 'not-checked-in', text: '未签到' });
        }
    });
});

// 验证密码
app.post('/api/password/validate', (req, res) => {
    const { class_name, name, password } = req.body;
    db.get('SELECT * FROM passwords WHERE class_name = ? AND name = ? AND password = ?', [class_name, name, password], (err, row) => {
        res.json({ valid: !!row });
    });
});

// 检查是否设置密码
app.post('/api/password/check', (req, res) => {
    const { class_name, name } = req.body;
    db.get('SELECT * FROM passwords WHERE class_name = ? AND name = ?', [class_name, name], (err, row) => {
        res.json({ hasPassword: !!row });
    });
});

// 设置密码
app.post('/api/password/set', (req, res) => {
    const { class_name, name, password } = req.body;
    db.run('INSERT INTO passwords (class_name, name, password) VALUES (?, ?, ?)', [class_name, name, password], (err) => {
        res.json({ success: !err });
    });
});

// 管理员验证
app.post('/api/admin/validate', (req, res) => {
    const { password } = req.body;
    // 默认管理员密码：admin123
    res.json({ valid: password === 'admin123' });
});

// 提交反馈
app.post('/api/feedback/add', (req, res) => {
    const { class_name, name, type, content } = req.body;
    const timestamp = new Date().toISOString();
    
    db.run('INSERT INTO feedback (class_name, name, type, content, timestamp, status) VALUES (?, ?, ?, ?, ?, ?)', 
        [class_name, name, type, content, timestamp, 'pending'], (err) => {
        if (err) {
            console.error('提交反馈失败:', err);
            res.json({ success: false, error: '提交失败' });
        } else {
            res.json({ success: true });
        }
    });
});

// 获取用户反馈
app.post('/api/feedback/user', (req, res) => {
    const { class_name, name } = req.body;
    
    db.all('SELECT * FROM feedback WHERE class_name = ? AND name = ? ORDER BY timestamp DESC', 
        [class_name, name], (err, rows) => {
        if (err) {
            res.json({ feedback: [] });
        } else {
            res.json({ feedback: rows });
        }
    });
});

// 获取所有反馈（管理员）
app.get('/api/feedback/all', (req, res) => {
    db.all('SELECT * FROM feedback ORDER BY timestamp DESC', (err, rows) => {
        if (err) {
            res.json({ feedback: [] });
        } else {
            res.json({ feedback: rows });
        }
    });
});

// 回复反馈
app.post('/api/feedback/reply', (req, res) => {
    const { id, reply } = req.body;
    
    db.run('UPDATE feedback SET status = ?, reply = ? WHERE id = ?', 
        ['replied', reply, id], (err) => {
        if (err) {
            console.error('回复反馈失败:', err);
            res.json({ success: false, error: '回复失败' });
        } else {
            res.json({ success: true });
        }
    });
});

// 添加日志
app.post('/api/logs/add', (req, res) => {
    const { type, user, ip, content } = req.body;
    const time = new Date().toLocaleString('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
    });
    
    db.run('INSERT INTO logs (type, time, user, ip, content) VALUES (?, ?, ?, ?, ?)', 
        [type, time, user, ip, content], (err) => {
        if (err) {
            console.error('添加日志失败:', err);
            res.json({ success: false, error: '添加日志失败' });
        } else {
            res.json({ success: true });
        }
    });
});

// 获取日志
app.get('/api/logs', (req, res) => {
    db.all('SELECT * FROM logs ORDER BY time DESC', (err, rows) => {
        if (err) {
            console.error('获取日志失败:', err);
            res.json({ logs: [] });
        } else {
            res.json({ logs: rows });
        }
    });
});

// 删除用户
app.post('/api/user/delete', (req, res) => {
    const { class_name, name, password } = req.body;
    
    // 首先验证密码
    db.get('SELECT * FROM passwords WHERE class_name = ? AND name = ? AND password = ?', [class_name, name, password], (err, row) => {
        if (err) {
            console.error('验证密码失败:', err);
            res.json({ success: false, error: '数据库错误' });
            return;
        }
        
        if (!row) {
            res.json({ success: false, error: '密码错误' });
            return;
        }
        
        // 使用更简单的方法：直接执行删除操作，SQLite会自动处理
        // 先删除请假记录
        db.run('DELETE FROM leaves WHERE class_name = ? AND name = ?', [class_name, name], (err) => {
            if (err) {
                console.error('删除请假记录失败:', err);
                res.json({ success: false, error: '删除请假记录失败' });
                return;
            }
            
            // 删除签到记录
            db.run('DELETE FROM checkins WHERE class_name = ? AND name = ?', [class_name, name], (err) => {
                if (err) {
                    console.error('删除签到记录失败:', err);
                    res.json({ success: false, error: '删除签到记录失败' });
                    return;
                }
                
                // 最后删除密码记录
                db.run('DELETE FROM passwords WHERE class_name = ? AND name = ?', [class_name, name], (err) => {
                    if (err) {
                        console.error('删除密码记录失败:', err);
                        res.json({ success: false, error: '删除密码记录失败' });
                        return;
                    }
                    
                    console.log(`用户 ${class_name} - ${name} 删除成功`);
                    res.json({ success: true });
                });
            });
        });
    });
});

// 启动服务器
app.listen(port, () => {
    console.log(`服务器运行在 http://localhost:${port}`);
});
