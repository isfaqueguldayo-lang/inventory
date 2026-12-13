const { app, BrowserWindow, dialog, ipcMain, shell } = require("electron");
const { randomBytes } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const net = require("node:net");
const { DatabaseSync } = require("node:sqlite");
const { getCurrentMachineId } = require("./machine-id");

const APP_NAME = "IshfaqInventory";
const DEVELOPMENT_URL = "http://127.0.0.1:3000";
let backendProcess;
let mainWindow;
let quitting = false;

app.setName(APP_NAME);

if (!app.requestSingleInstanceLock()) {
    app.quit();
} else {
    app.on("second-instance", () => {
        if (!mainWindow) return;
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
    });

    app.whenReady().then(startApplication).catch((error) => {
        if (!quitting) {
            dialog.showErrorBox(
                `${APP_NAME} could not start`,
                error instanceof Error ? error.message : String(error)
            );
            app.quit();
        }
    });
}

app.on("before-quit", () => {
    quitting = true;
    backendProcess?.kill();
});

app.on("window-all-closed", () => {
    app.quit();
});

function getUserDataDirectory() {
    const directory = app.getPath("userData");
    fs.mkdirSync(directory, { recursive: true });
    return directory;
}

function getAuthSecret(userDataDirectory) {
    const secretPath = path.join(userDataDirectory, "auth.secret");
    if (fs.existsSync(secretPath)) {
        return fs.readFileSync(secretPath, "utf8").trim();
    }

    const secret = randomBytes(32).toString("base64url");
    fs.writeFileSync(secretPath, secret, { mode: 0o600 });
    return secret;
}

function getDatabaseUrl(userDataDirectory) {
    const databasePath = path.join(userDataDirectory, "inventory.db");
    const normalizedPath = databasePath.replace(/\\/g, "/");
    return `file:${normalizedPath}`;
}

function getNodeCommand() {
    if (app.isPackaged) {
        return {
            executable: process.execPath,
            env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
        };
    }

    if (!app.isPackaged && process.env.npm_node_execpath) {
        return {
            executable: process.env.npm_node_execpath,
            env: { ...process.env },
        };
    }

    return {
        executable: process.execPath,
        env: { ...process.env },
    };
}

function getPackagedResources() {
    return process.resourcesPath;
}

function initializeDatabase(userDataDirectory) {
    const databasePath = path.join(userDataDirectory, "inventory.db");
    if (fs.existsSync(databasePath)) return;

    const templatePath = app.isPackaged
        ? path.join(getPackagedResources(), "template.db")
        : path.resolve(__dirname, "..", "prisma", "template.db");
    if (!fs.existsSync(templatePath)) {
        throw new Error(`SQLite database template is missing: ${templatePath}`);
    }

    fs.copyFileSync(templatePath, databasePath);
}

function isLicensedForCurrentMachine(userDataDirectory) {
    const databasePath = path.join(userDataDirectory, "inventory.db");
    const database = new DatabaseSync(databasePath, { readOnly: true });

    try {
        const config = database
            .prepare("SELECT machine_id, is_activated FROM system_config WHERE id = ?")
            .get("default");

        return !config?.is_activated ||
            config.machine_id === getCurrentMachineId();
    } finally {
        database.close();
    }
}

function findFreePort() {
    return new Promise((resolve, reject) => {
        const server = net.createServer();
        server.once("error", reject);
        server.listen(0, "127.0.0.1", () => {
            const address = server.address();
            if (!address || typeof address === "string") {
                server.close();
                reject(new Error("Could not allocate a local port."));
                return;
            }
            server.close((error) => error ? reject(error) : resolve(address.port));
        });
    });
}

function startBackend(port, env, userDataDirectory) {
    const projectRoot = path.resolve(__dirname, "..");
    const scriptPath = app.isPackaged
        ? path.join(getPackagedResources(), "app-server", "server.js")
        : path.join(projectRoot, "node_modules", "next", "dist", "bin", "next");
    const args = app.isPackaged
        ? [scriptPath]
        : [scriptPath, "dev", "--hostname", "127.0.0.1", "--port", String(port)];
    const cwd = app.isPackaged
        ? path.join(getPackagedResources(), "app-server")
        : projectRoot;
    const { executable, env: nodeEnv } = getNodeCommand();
    const logPath = path.join(userDataDirectory, "server.log");
    const logStream = fs.createWriteStream(logPath, { flags: "a" });
    const stderrLines = [];
    let stderrRemainder = "";
    let logError;
    let failureShown = false;

    const showServerError = (title, message) => {
        if (quitting || failureShown) return;
        failureShown = true;
        dialog.showErrorBox(title, message);
        app.quit();
    };

    logStream.once("error", (error) => {
        logError = error;
        showServerError(
            `${APP_NAME} logging error`,
            `Could not write server output to ${logPath}: ${error.message}`
        );
    });
    logStream.write(`\n--- Server started ${new Date().toISOString()} ---\n`);

    backendProcess = spawn(executable, args, {
        cwd,
        env: { ...nodeEnv, ...env },
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
    });

    backendProcess.stdout.on("data", (chunk) => {
        if (!logError) {
            logStream.write(`[${new Date().toISOString()}] [stdout] ${chunk.toString()}`);
        }
    });
    backendProcess.stderr.on("data", (chunk) => {
        const text = chunk.toString();
        if (!logError) {
            logStream.write(`[${new Date().toISOString()}] [stderr] ${text}`);
        }

        const lines = `${stderrRemainder}${text}`.split(/\r?\n/);
        stderrRemainder = lines.pop() || "";
        stderrLines.push(...lines);
        if (stderrLines.length > 15) {
            stderrLines.splice(0, stderrLines.length - 15);
        }
    });

    backendProcess.once("error", (error) => {
        logStream.end();
        showServerError(
            `${APP_NAME} server error`,
            `${error.message}\n\nServer log: ${logPath}`
        );
    });
    backendProcess.once("exit", (code) => {
        logStream.end(() => {
            if (code === 0 || quitting) return;
            const stderrTail = [...stderrLines, stderrRemainder]
                .filter(Boolean)
                .slice(-15)
                .join("\n");
            const details = stderrTail || "No stderr output was captured.";
            showServerError(
                `${APP_NAME} server stopped`,
                `The local application server exited with code ${code ?? "unknown"}.\n\n` +
                    `Server log: ${logPath}\n\nLast stderr lines:\n${details}`
            );
        });
    });
}

async function waitForBackend(url) {
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
        if (backendProcess?.exitCode !== null && backendProcess?.exitCode !== undefined) {
            throw new Error(`The local application server exited with code ${backendProcess.exitCode}.`);
        }

        try {
            const response = await fetch(url, { signal: AbortSignal.timeout(2000) });
            if (response.status < 500) return;
        } catch {
            await new Promise((resolve) => setTimeout(resolve, 300));
        }
    }
    throw new Error("The local application server did not become ready in time.");
}

function openDesktopWindow(url) {
    const origin = new URL(url).origin;
    mainWindow = new BrowserWindow({
        width: 1440,
        height: 900,
        minWidth: 900,
        minHeight: 640,
        show: false,
        title: "Ishfaq Inventory",
        autoHideMenuBar: true,
        webPreferences: {
            preload: path.join(__dirname, "preload.js"),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
        },
    });

    mainWindow.webContents.setWindowOpenHandler(({ url: targetUrl }) => {
        if (targetUrl === "about:blank") {
            return {
                action: "allow",
                overrideBrowserWindowOptions: {
                    autoHideMenuBar: true,
                    webPreferences: {
                        preload: path.join(__dirname, "preload.js"),
                        contextIsolation: true,
                        nodeIntegration: false,
                        sandbox: true,
                    },
                },
            };
        }
        if (/^https?:\/\//i.test(targetUrl)) {
            void shell.openExternal(targetUrl);
        }
        return { action: "deny" };
    });

    mainWindow.webContents.on("will-navigate", (event, targetUrl) => {
        if (new URL(targetUrl).origin !== origin) {
            event.preventDefault();
            if (/^https?:\/\//i.test(targetUrl)) void shell.openExternal(targetUrl);
        }
    });

    mainWindow.once("ready-to-show", () => mainWindow?.show());
    mainWindow.on("closed", () => {
        mainWindow = undefined;
    });
    void mainWindow.loadURL(url);
}

async function startApplication() {
    const userDataDirectory = getUserDataDirectory();
    const databaseUrl = getDatabaseUrl(userDataDirectory);
    initializeDatabase(userDataDirectory);

    if (!isLicensedForCurrentMachine(userDataDirectory)) {
        dialog.showErrorBox(
            "Unauthorized Machine",
            "Unauthorized Machine: This software is licensed to another computer."
        );
        app.quit();
        return;
    }

    const port = app.isPackaged ? await findFreePort() : 3000;
    const url = app.isPackaged
        ? `http://127.0.0.1:${port}`
        : DEVELOPMENT_URL;
    const authSecret = getAuthSecret(userDataDirectory);
    const env = {
        DATABASE_URL: databaseUrl,
        AUTH_SECRET: authSecret,
        NEXTAUTH_SECRET: authSecret,
        AUTH_TRUST_HOST: "true",
        NEXTAUTH_URL: url,
        AUTH_URL: url,
        UPLOADS_DIR: path.join(userDataDirectory, "uploads"),
        HOSTNAME: "127.0.0.1",
        PORT: String(port),
        NEXT_TELEMETRY_DISABLED: "1",
        NODE_ENV: app.isPackaged ? "production" : "development",
    };

    startBackend(port, env, userDataDirectory);
    await waitForBackend(url);

    ipcMain.handle("ishfaq-inventory:print", async (event) => {
        const webContents = event.sender;
        if (webContents.isDestroyed()) {
            return { success: false, error: "Print window is no longer available." };
        }

        return new Promise((resolve) => {
            webContents.print(
                { silent: false, printBackground: true },
                (success, failureReason) => resolve({
                    success,
                    ...(success ? {} : { error: failureReason || "Printing was cancelled." }),
                })
            );
        });
    });

    openDesktopWindow(url);
}
