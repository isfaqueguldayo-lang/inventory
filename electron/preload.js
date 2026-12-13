const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("ishfaqInventory", {
    print: () => ipcRenderer.invoke("ishfaq-inventory:print"),
});
