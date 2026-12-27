// =========================
// AUTH: login / logout / session
// =========================
let currentUser = null;      // { id, name, role } while logged in
let appStarted = false;
let loginVisible = false;
let rosterMembers = [];

const loginScreen = document.getElementById("loginScreen");
const loginForm = document.getElementById("loginForm");
const loginMember = document.getElementById("loginMember");
const loginPin = document.getElementById("loginPin");
const loginPinLabel = document.getElementById("loginPinLabel");
const loginConfirmGroup = document.getElementById("loginConfirmGroup");
const loginPinConfirm = document.getElementById("loginPinConfirm");
const loginSubtitle = document.getElementById("loginSubtitle");
const loginSubmit = document.getElementById("loginSubmit");
const loginError = document.getElementById("loginError");

// Any API answer of 401 while logged in means the session ended: go back to the login screen.
const nativeFetch = window.fetch.bind(window);
window.fetch = async function (input, init) {
    const response = await nativeFetch(input, init);
    if (response.status === 401 && currentUser) {
        showLogin("ເຊດຊັນໝົດອາຍຸ ກະລຸນາເຂົ້າສູ່ລະບົບອີກຄັ້ງ");
    }
    return response;
};

async function authRequest(body) {
    const response = await nativeFetch("api/auth.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
    });
    const result = await response.json();
    if (!response.ok) {
        const error = new Error(result.error || "ດຳເນີນການບໍ່ສຳເລັດ");
        error.code = result.code;
        throw error;
    }
    return result;
}

function setLoginError(message) {
    loginError.textContent = message || "";
    loginError.hidden = !message;
}

function selectedRosterMember() {
    return rosterMembers.find(member => String(member.id) === loginMember.value) || null;
}

function updateLoginMode() {
    const member = selectedRosterMember();
    const setup = Boolean(member) && !member.hasPin;
    loginConfirmGroup.hidden = !setup;
    loginPin.autocomplete = setup ? "new-password" : "current-password";
    loginPinLabel.textContent = setup ? "ຕັ້ງ PIN ໃໝ່" : "PIN";
    loginSubtitle.textContent = setup
        ? "ນີ້ແມ່ນການເຂົ້າຄັ້ງທຳອິດ ກະລຸນາຕັ້ງ PIN ຂອງເຈົ້າເອງ"
        : "ເລືອກຊື່ຂອງເຈົ້າ ແລ້ວປ້ອນ PIN";
    loginSubmit.textContent = setup ? "ຕັ້ງ PIN ແລະ ເຂົ້າສູ່ລະບົບ" : "ເຂົ້າສູ່ລະບົບ";
}

function renderLoginMembers(selectedId = "") {
    loginMember.replaceChildren();
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "-- ເລືອກຊື່ --";
    loginMember.appendChild(placeholder);
    rosterMembers.forEach(member => {
        const option = document.createElement("option");
        option.value = String(member.id);
        option.textContent = member.hasPin ? member.name : `${member.name} (ຍັງບໍ່ໄດ້ຕັ້ງ PIN)`;
        loginMember.appendChild(option);
    });
    loginMember.value = rosterMembers.some(member => String(member.id) === String(selectedId)) ? String(selectedId) : "";
    updateLoginMode();
}

async function loadRoster() {
    const response = await nativeFetch("api/auth.php?action=roster", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "ໂຫຼດລາຍຊື່ສະມາຊິກບໍ່ສຳເລັດ");
    rosterMembers = result.members || [];
    renderLoginMembers(loginMember.value);
    loginSubmit.disabled = rosterMembers.length === 0;
    if (rosterMembers.length === 0) {
        setLoginError("ຍັງບໍ່ມີສະມາຊິກໃນລະບົບ ກະລຸນາເພີ່ມສະມາຊິກຜ່ານ phpMyAdmin ກ່ອນ");
    }
}

async function showLogin(message = "") {
    currentUser = null;
    document.querySelectorAll("dialog[open]").forEach(dialog => dialog.close());
    document.body.classList.remove("authenticated", "auth-checking", "is-admin");
    const alreadyVisible = loginVisible;
    loginVisible = true;
    loginPin.value = "";
    loginPinConfirm.value = "";
    setLoginError(message);
    if (alreadyVisible) return;
    try {
        await loadRoster();
    } catch (error) {
        setLoginError(error.message);
    }
    loginMember.focus();
}

function applyUserToUI() {
    if (!currentUser) return;
    const isAdmin = currentUser.role === "admin";
    document.body.classList.toggle("is-admin", isAdmin);
    document.getElementById("userName").textContent = currentUser.name;
    document.getElementById("userAvatar").textContent = Array.from(currentUser.name)[0] || "U";
    document.getElementById("userRole").hidden = !isAdmin;
    const welcome = document.getElementById("welcomeName");
    if (welcome) welcome.textContent = currentUser.name;
    document.querySelectorAll("[data-admin-only]").forEach(element => { element.hidden = !isAdmin; });
    const manageButton = document.getElementById("manageMembersBtn");
    if (manageButton) manageButton.hidden = !isAdmin;
}

function enterApp(user) {
    currentUser = user;
    loginVisible = false;
    loginPin.value = "";
    loginPinConfirm.value = "";
    setLoginError("");
    document.body.classList.remove("auth-checking");
    document.body.classList.add("authenticated");
    applyUserToUI();
    if (!appStarted) {
        appStarted = true;
        initApp();
    }
}

async function startAuth() {
    try {
        const response = await nativeFetch("api/auth.php?action=me", { cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "ກວດສອບການເຂົ້າສູ່ລະບົບບໍ່ສຳເລັດ");
        if (result.user) {
            enterApp(result.user);
            return;
        }
        await showLogin();
    } catch (error) {
        await showLogin(error.message);
    }
}

loginMember.addEventListener("change", () => {
    setLoginError("");
    loginPin.value = "";
    loginPinConfirm.value = "";
    updateLoginMode();
    loginPin.focus();
});

loginForm.addEventListener("submit", async event => {
    event.preventDefault();
    const member = selectedRosterMember();
    if (!member) { setLoginError("ກະລຸນາເລືອກຊື່ສະມາຊິກ"); loginMember.focus(); return; }
    const setup = !member.hasPin;
    const pin = loginPin.value.trim();
    if (!/^[0-9]{4,6}$/.test(pin)) { setLoginError("PIN ຕ້ອງເປັນຕົວເລກ 4-6 ຫຼັກ"); loginPin.focus(); return; }
    if (setup && pin !== loginPinConfirm.value.trim()) { setLoginError("PIN ທີ່ຢືນຢັນບໍ່ຕົງກັນ"); loginPinConfirm.focus(); return; }

    setLoginError("");
    loginSubmit.disabled = true;
    try {
        const result = await authRequest(setup
            ? { action: "setup_pin", memberId: member.id, pin, confirmPin: loginPinConfirm.value.trim() }
            : { action: "login", memberId: member.id, pin });
        if (appStarted) { window.location.reload(); return; }   // session came back after expiry: reload clean data
        enterApp(result.user);
    } catch (error) {
        setLoginError(error.message);
        loginPin.value = "";
        loginPinConfirm.value = "";
        if (error.code === "pin_not_set" || error.code === "pin_already_set") {
            try { await loadRoster(); } catch (rosterError) { console.error(rosterError); }
        }
        loginPin.focus();
    } finally {
        loginSubmit.disabled = rosterMembers.length === 0;
    }
});

document.getElementById("logoutBtn").addEventListener("click", async () => {
    try { await authRequest({ action: "logout" }); } catch (error) { console.error(error); }
    window.location.reload();
});

// Change my own PIN
const changePinDialog = document.getElementById("changePinDialog");
const changePinForm = document.getElementById("changePinForm");
const changePinError = document.getElementById("changePinError");
const currentPinInput = document.getElementById("currentPinInput");
const newPinInput = document.getElementById("newPinInput");
const confirmPinInput = document.getElementById("confirmPinInput");
const saveChangePinBtn = document.getElementById("saveChangePinBtn");

function setChangePinError(message) {
    changePinError.textContent = message || "";
    changePinError.hidden = !message;
}

function closeChangePinDialog() {
    changePinDialog.close();
    changePinForm.reset();
    setChangePinError("");
}

document.getElementById("changePinBtn").addEventListener("click", () => {
    changePinForm.reset();
    setChangePinError("");
    changePinDialog.showModal();
    currentPinInput.focus();
});
document.getElementById("closeChangePinDialog").addEventListener("click", closeChangePinDialog);
document.getElementById("cancelChangePinBtn").addEventListener("click", closeChangePinDialog);

changePinForm.addEventListener("submit", async event => {
    event.preventDefault();
    const currentPin = currentPinInput.value.trim();
    const newPin = newPinInput.value.trim();
    const confirmPin = confirmPinInput.value.trim();
    if (!/^[0-9]{4,6}$/.test(currentPin) || !/^[0-9]{4,6}$/.test(newPin)) { setChangePinError("PIN ຕ້ອງເປັນຕົວເລກ 4-6 ຫຼັກ"); return; }
    if (newPin !== confirmPin) { setChangePinError("PIN ໃໝ່ທີ່ຢືນຢັນບໍ່ຕົງກັນ"); return; }
    saveChangePinBtn.disabled = true;
    try {
        await authRequest({ action: "change_pin", currentPin, newPin, confirmPin });
        closeChangePinDialog();
        alert("ປ່ຽນ PIN ສຳເລັດ");
    } catch (error) {
        setChangePinError(error.message);
    } finally {
        saveChangePinBtn.disabled = false;
    }
});


/* =========================
   INVENTORY SYSTEM
========================= */

// 1. โหลดข้อมูลสิ่งของจาก API
let items = [];
let borrowRecords = [];
let activeBorrowByItem = new Map();

async function loadItemsFromAPI() {
    try {
        const response = await fetch("api/items.php");

        if (!response.ok) {
            throw new Error("โหลดข้อมูลสิ่งของไม่สำเร็จ");
        }

        items = await response.json();

    } catch (error) {
        console.error("โหลดข้อมูลสิ่งของไม่สำเร็จ", error);
        alert("ไม่สามารถโหลดข้อมูลสิ่งของจากฐานข้อมูลได้");
    }
}


// 2. เลือก HTML Elements
const itemTableBody = document.getElementById("itemTableBody");
const searchItem = document.getElementById("searchItem");
const clearItemSearch = document.getElementById("clearItemSearch");
const filterItemCategory = document.getElementById("filterItemCategory");
const filterItemStatus = document.getElementById("filterItemStatus");
const filterItemLocation = document.getElementById("filterItemLocation");
const searchResultCount = document.getElementById("searchResultCount");
const emptyMessage = document.getElementById("emptyMessage");

const totalItems = document.getElementById("totalItems");
const availableItems = document.getElementById("availableItems");
const unknownItems = document.getElementById("unknownItems");

const addItemBtn = document.getElementById("addItemBtn");
const itemDialog = document.getElementById("itemDialog");
const itemForm = document.getElementById("itemForm");

const closeItemDialog = document.getElementById("closeItemDialog");
const cancelItemBtn = document.getElementById("cancelItemBtn");

const itemName = document.getElementById("itemName");
const itemCategory = document.getElementById("itemCategory");
const itemType = document.getElementById("itemType");
const itemQuantity = document.getElementById("itemQuantity");
const itemStatus = document.getElementById("itemStatus");
const itemPrivate = document.getElementById("itemPrivate");
const itemPrivateHint = document.getElementById("itemPrivateHint");
const ITEM_PRIVATE_HINT = itemPrivateHint ? itemPrivateHint.textContent : "";
const itemFormTitle = document.querySelector(".form-heading h2");
const itemSubmitBtn = itemForm.querySelector('button[type="submit"]');

const itemLocationsContainer =
    document.getElementById("itemLocationsContainer");

const addItemLocationBtn =
    document.getElementById("addItemLocationBtn");

function getLocationPath(location) {
    const names = [location.name];
    let parentId = location.parentId;

    while (parentId) {
        const parent = locations.find(
            item => item.id === parentId
        );

        if (!parent) break;

        names.unshift(parent.name);
        parentId = parent.parentId;
    }

    return names.join(" > ");
}

function addItemLocationRow(locationId = "", quantity = 1) {
    const row = document.createElement("div");
    row.className = "item-location-row";

    const select = document.createElement("select");
    select.className = "item-location-select";
    select.required = true;

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "เลือกตำแหน่งจัดเก็บ";
    select.appendChild(placeholder);

    locations
        .filter(location => location.type !== "house")
        .forEach(location => {
            const option = document.createElement("option");
            option.value = location.id;
            option.textContent = getLocationPath(location);
            select.appendChild(option);
        });

    select.value = locationId;

    const amount = document.createElement("input");
    amount.type = "number";
    amount.className = "item-location-quantity";
    amount.min = "1";
    amount.max = "999999";
    amount.step = "1";
    amount.value = quantity;
    amount.required = true;
    amount.setAttribute("aria-label", "จำนวนในตำแหน่งนี้");

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "btn-delete";
    removeBtn.textContent = "ลบ";
    removeBtn.addEventListener("click", function () {
        row.remove();
    });

    row.append(select, amount, removeBtn);
    itemLocationsContainer.appendChild(row);
}

addItemLocationBtn.addEventListener("click", function () {
    addItemLocationRow();
});


// null หมายถึงกำลังเพิ่มสิ่งของใหม่
let editingItemId = null;



// 4. แสดงรายการสิ่งของ


function renderItems(data) {
    itemTableBody.replaceChildren();
    emptyMessage.hidden = data.length > 0;

    data.forEach(function (item) {
        const row = document.createElement("tr");

        const activeBorrow = activeBorrowByItem.get(String(item.id));
        const statusText = activeBorrow ? "ກຳລັງໃຊ້ງານ" : (item.status === "available" ? "ພ້ອມໃຊ້ງານ" : "ບໍ່ຮູ້ຕຳແໜ່ງ");
        const statusClass = activeBorrow ? "status-borrowed" : (item.status === "available" ? "status-available" : "status-unknown");

        // ข้อมูลพื้นฐานของสิ่งของ
        [item.id, item.name, item.category, item.quantity]
            .forEach(function (value) {
                const td = document.createElement("td");
                td.textContent = value;
                row.appendChild(td);
            });

        if (item.isPrivate) {
            const badge = document.createElement("span");
            badge.className = "private-badge";
            badge.textContent = "🔒 ສ່ວນຕົວ";
            row.children[1].append(" ", badge);
        }

        // ตำแหน่งจัดเก็บ
        const locationTd = document.createElement("td");
        const savedLocations = item.storageLocations || [];

        if (savedLocations.length === 0) {
            locationTd.textContent =
                item.status === "unknown"
                    ? "ไม่ทราบตำแหน่ง"
                    : "ยังไม่ได้ระบุตำแหน่ง";
        } else {
            savedLocations.forEach(function (entry) {
                const location = locations.find(function (loc) {
                    return loc.id === entry.locationId;
                });

                const locationLine = document.createElement("div");
                locationLine.className = "item-location-info";

                // แสดงเฉพาะชื่อปลายทาง
                const locationName = document.createElement("div");
                locationName.textContent = location
                    ? location.name
                    : "ไม่พบตำแหน่งจัดเก็บนี้";

                locationLine.appendChild(locationName);

                // สร้างข้อความเส้นทางเต็ม โดยซ่อนไว้ก่อน
                const pathText = document.createElement("div");
                pathText.className = "item-location-path";
                pathText.textContent = location
                    ? getLocationPath(location)
                    : "ไม่พบตำแหน่งจัดเก็บนี้";
                pathText.hidden = true;

                // ปุ่มเปิดและซ่อนเส้นทาง
                if (location) {
                    const pathBtn = document.createElement("button");
                    pathBtn.type = "button";
                    pathBtn.className = "btn-secondary";
                    pathBtn.textContent = "ดูเส้นทาง";

                    pathBtn.addEventListener("click", function () {
                        pathText.hidden = !pathText.hidden;
                        pathBtn.textContent = pathText.hidden
                            ? "ดูเส้นทาง"
                            : "ซ่อนเส้นทาง";
                    });

                    locationLine.appendChild(pathBtn);
                }

                const quantityText = document.createElement("small");
                quantityText.textContent =
                    "จำนวน " + entry.quantity + " ชิ้น";

                locationLine.append(pathText, quantityText);
                locationTd.appendChild(locationLine);
            });
        }

        row.appendChild(locationTd);


        // สถานะ
        const statusTd = document.createElement("td");
        const badge = document.createElement("span");

        badge.className = "item-status " + statusClass;
        badge.textContent = statusText;

        statusTd.appendChild(badge);
        row.appendChild(statusTd);

        // ช่องจัดการ
        const actionsTd = document.createElement("td");
        const actions = document.createElement("div");
        actions.className = "item-actions";

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "btn-edit";
        editBtn.textContent = "แก้ไข";

        editBtn.addEventListener("click", function () {
            editItem(item.id);
        });

        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.className = "btn-delete";
        deleteBtn.textContent = "ลบ";

        deleteBtn.addEventListener("click", function () {
            deleteItem(item.id);
        });

        if (activeBorrow) {
            const returnBtn = document.createElement("button");
            returnBtn.type = "button";
            returnBtn.className = "btn-return";
            returnBtn.textContent = "ເອົາມາຄືນ";
            returnBtn.addEventListener("click", () => handleBorrowAction(item.id, "return"));
            actions.appendChild(returnBtn);
        } else if (item.status === "available") {
            const borrowBtn = document.createElement("button");
            borrowBtn.type = "button";
            borrowBtn.className = "btn-borrow";
            borrowBtn.textContent = "ເອົາໄປໃຊ້ງານ";
            borrowBtn.addEventListener("click", () => handleBorrowAction(item.id, "borrow"));
            actions.appendChild(borrowBtn);
        }
        if (!activeBorrow) actions.append(editBtn, deleteBtn);
        actionsTd.appendChild(actions);
        row.appendChild(actionsTd);

        itemTableBody.appendChild(row);
    });
}




// 5. อัปเดตตัวเลขสรุป
function updateInventorySummary() {
    totalItems.textContent = items.length;

    availableItems.textContent = items.filter(
        item => item.status === "available" && !activeBorrowByItem.has(String(item.id))
    ).length;
    const dashboardBorrowed = document.getElementById("dashboardBorrowedRecords");
    if (dashboardBorrowed) {
        dashboardBorrowed.textContent = String(activeBorrowByItem.size);
    }

    unknownItems.textContent = items.filter(
        item => item.status === "unknown"
    ).length;
}


// 6. ค้นหาและกรองสิ่งของ
function updateInventoryFilterOptions() {
    const selectedCategory = filterItemCategory.value;
    const selectedLocation = filterItemLocation.value;
    const categories = [...new Set(items.map(item => String(item.category || "").trim()).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, "th"));

    filterItemCategory.replaceChildren(new Option("ทุกหมวดหมู่", ""));
    categories.forEach(category => filterItemCategory.add(new Option(category, category)));
    if (categories.includes(selectedCategory)) filterItemCategory.value = selectedCategory;

    const locationOptions = locations.filter(location => location.type !== "house").slice()
        .sort((a, b) => getLocationPath(a).localeCompare(getLocationPath(b), "th"));
    filterItemLocation.replaceChildren(new Option("ทุกตำแหน่ง", ""));
    locationOptions.forEach(location => filterItemLocation.add(new Option(getLocationPath(location), location.id)));
    if (locationOptions.some(location => String(location.id) === selectedLocation)) filterItemLocation.value = selectedLocation;
}

function refreshInventory() {
    updateInventoryFilterOptions();
    const keyword = searchItem.value.trim().toLocaleLowerCase();
    const selectedCategory = filterItemCategory.value;
    const selectedStatus = filterItemStatus.value;
    const selectedLocation = filterItemLocation.value;

    const filtered = items.filter(function (item) {
        const storageLocations = item.storageLocations || [];
        const locationText = storageLocations.map(entry => {
            const location = locations.find(loc => String(loc.id) === String(entry.locationId));
            return location ? getLocationPath(location) : "ไม่พบตำแหน่งจัดเก็บ";
        }).join(" ");
        const isBorrowed = activeBorrowByItem.has(String(item.id));
        const effectiveStatus = isBorrowed ? "borrowed" : item.status;
        const statusLabel = isBorrowed
            ? "ກຳລັງໃຊ້ງານ"
            : (item.status === "available" ? "ພ້ອມໃຊ້ງານ" : "ບໍ່ຮູ້ຕຳແໜ່ງ");
        const searchableText = [item.id, item.name, item.category, statusLabel, locationText]
            .join(" ").toLocaleLowerCase();
        const matchesKeyword = !keyword || searchableText.includes(keyword);
        const matchesCategory = !selectedCategory || item.category === selectedCategory;
        const matchesStatus = !selectedStatus || effectiveStatus === selectedStatus;
        const matchesLocation = !selectedLocation || storageLocations.some(
            entry => String(entry.locationId) === String(selectedLocation)
        );
        return matchesKeyword && matchesCategory && matchesStatus && matchesLocation;
    });

    renderItems(filtered);
    updateInventorySummary();
    const hasFilters = Boolean(keyword || selectedCategory || selectedStatus || selectedLocation);
    searchResultCount.textContent = hasFilters
        ? `ພົບ ${filtered.length} ລາຍການ ຈາກທັງໝົດ ${items.length} ລາຍການ`
        : `ທັງໝົດ ${items.length} ລາຍການ`;
    clearItemSearch.hidden = !hasFilters;
    emptyMessage.textContent = hasFilters
        ? "ບໍ່ພົບສິ່ງຂອງທີ່ກົງກັບການຄົ້ນຫາ"
        : "ຍັງບໍ່ມີສິ່ງຂອງໃນລາຍການ";
}

searchItem.addEventListener("input", refreshInventory);
filterItemCategory.addEventListener("change", refreshInventory);
filterItemStatus.addEventListener("change", refreshInventory);
filterItemLocation.addEventListener("change", refreshInventory);
clearItemSearch.addEventListener("click", function () {
    searchItem.value = "";
    filterItemCategory.value = "";
    filterItemStatus.value = "";
    filterItemLocation.value = "";
    refreshInventory();
    searchItem.focus();
});


// 7. เปิดฟอร์มเพิ่มสิ่งของ
addItemBtn.addEventListener("click", function () {
    if (!getSelectedMemberId()) {
        alert("ກະລຸນາເລືອກສະມາຊິກກ່ອນ");
        return;
    }
    editingItemId = null;

    itemForm.reset();
    itemPrivate.disabled = false;
    itemPrivateHint.textContent = ITEM_PRIVATE_HINT;
    itemFormTitle.textContent = "เพิ่มสิ่งของใหม่";
    itemSubmitBtn.textContent = "บันทึกสิ่งของ";

    itemDialog.showModal();
    itemName.focus();
});


// 8. ปิดฟอร์ม
function closeForm() {
    itemDialog.close();
}

closeItemDialog.addEventListener("click", closeForm);
cancelItemBtn.addEventListener("click", closeForm);


// 9. เพิ่มและแก้ไขสิ่งของผ่าน API

itemForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (!getSelectedMemberId()) {
        alert("ກະລຸນາເລືອກສະມາຊິກກ່ອນ");
        return;
    }

    const name = itemName.value.trim();
    const category = itemCategory.value.trim();
    const quantity = Number(itemQuantity.value);

    if (
        !name ||
        !category ||
        !Number.isSafeInteger(quantity) ||
        quantity < 1 ||
        quantity > 999999
    ) {
        alert("กรุณากรอกข้อมูลให้ถูกต้อง");
        return;
    }

    if (itemType.value === "individual" && quantity !== 1) {
        alert("สิ่งของแบบแยกชิ้น เพิ่มได้ครั้งละ 1 ชิ้น");
        return;
    }

    const locationRows = [
        ...itemLocationsContainer.querySelectorAll(".item-location-row")
    ];

    const storageLocations = [];
    const usedLocationIds = new Set();

    for (const row of locationRows) {
        const locationId =
            row.querySelector(".item-location-select").value;

        const locationQuantity = Number(
            row.querySelector(".item-location-quantity").value
        );

        if (!locationId) {
            alert("กรุณาเลือกตำแหน่งจัดเก็บให้ครบ");
            return;
        }

        if (usedLocationIds.has(locationId)) {
            alert("ห้ามเลือกตำแหน่งเดิมซ้ำ");
            return;
        }

        if (
            !Number.isSafeInteger(locationQuantity) ||
            locationQuantity < 1 ||
            locationQuantity > 999999
        ) {
            alert("กรุณากรอกจำนวนในแต่ละตำแหน่งให้ถูกต้อง");
            return;
        }

        usedLocationIds.add(locationId);

        storageLocations.push({
            locationId: locationId,
            quantity: locationQuantity
        });
    }

    const storedQuantity = storageLocations.reduce(
        (total, entry) => total + entry.quantity,
        0
    );

    if (
        storageLocations.length > 0 &&
        storedQuantity !== quantity
    ) {
        alert("จำนวนในตำแหน่งต่าง ๆ ต้องรวมกันเท่ากับจำนวนสิ่งของทั้งหมด");
        return;
    }

    if (
        itemStatus.value === "available" &&
        storageLocations.length === 0
    ) {
        alert("กรุณาเลือกตำแหน่งจัดเก็บ หรือเปลี่ยนสถานะเป็นไม่ทราบตำแหน่ง");
        return;
    }

    // เตรียมข้อมูลส่งให้ API
    const itemData = {
        name: name,
        category: category,
        type: itemType.value,
        quantity: quantity,
        status: itemStatus.value,
        storageLocations: storageLocations
    };
    // Only the owner may change this setting; for someone else's public item the box is disabled and not sent.
    if (!itemPrivate.disabled) {
        itemData.isPrivate = itemPrivate.checked;
    }

    // เลือก POST หรือ PUT ตามสถานะการแก้ไข
    const isEditing = editingItemId !== null;

    if (isEditing) {
        itemData.id = editingItemId;
    }

    try {
        const response = await fetch("api/items.php", {
            method: isEditing ? "PUT" : "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(itemData)
        });

        const result = await response.json();

        if (!response.ok) {
            alert(result.error || "บันทึกข้อมูลไม่สำเร็จ");
            return;
        }

        // รับข้อมูลล่าสุดที่ API ส่งกลับมา
        if (isEditing) {
            items = items.map(function (item) {
                return item.id === editingItemId
                    ? result.item
                    : item;
            });
        } else {
            items.push(result.item);
        }

        refreshInventory();
        await Promise.all([loadActivityHistory(), loadReportsFromAPI()]);

        itemDialog.close();
        itemForm.reset();
        itemLocationsContainer.replaceChildren();
        editingItemId = null;

        alert(result.message);

    } catch (error) {
        console.error("บันทึกข้อมูลไม่สำเร็จ:", error);
        alert("ไม่สามารถเชื่อมต่อกับ API ได้");
    }
});


// ลบสิ่งของผ่าน API
async function deleteItem(id) {
    if (!getSelectedMemberId()) {
        alert("ກະລຸນາເລືອກສະມາຊິກກ່ອນ");
        return;
    }
    const item = items.find(function (item) {
        return item.id === id;
    });

    if (!item) {
        return;
    }

    const confirmed = confirm(
        `ต้องการลบ "${item.name}" ใช่หรือไม่?\nการลบนี้ไม่สามารถย้อนกลับได้`
    );

    if (!confirmed) {
        return;
    }

    try {
        const response = await fetch(
            `api/items.php?id=${encodeURIComponent(id)}`,
            {
                method: "DELETE"
            }
        );

        const result = await response.json();

        if (!response.ok) {
            alert(result.error || "ลบข้อมูลไม่สำเร็จ");
            return;
        }

        items = items.filter(function (item) {
            return item.id !== id;
        });

        refreshInventory();
        await Promise.all([loadActivityHistory(), loadReportsFromAPI()]);

        alert(result.message);

    } catch (error) {
        console.error("ลบข้อมูลไม่สำเร็จ:", error);
        alert("ไม่สามารถเชื่อมต่อกับ API ได้");
    }
}


/* =========================
   แก้ไขข้อมูลสิ่งของ
========================= */


function editItem(id) {
    if (!getSelectedMemberId()) {
        alert("ກະລຸນາເລືອກສະມາຊິກກ່ອນ");
        return;
    }
    const item = items.find(function (item) {
        return item.id === id;
    });

    if (!item) {
        alert("ไม่พบสิ่งของที่ต้องการแก้ไข");
        return;
    }

    editingItemId = id;

    itemName.value = item.name;
    itemCategory.value = item.category;
    itemType.value = item.type || "quantity";
    itemQuantity.value = item.quantity;
    itemStatus.value = item.status;
    itemPrivate.checked = Boolean(item.isPrivate);
    itemPrivate.disabled = !item.isOwner;
    itemPrivateHint.textContent = item.isOwner
        ? ITEM_PRIVATE_HINT
        : "ມີແຕ່ເຈົ້າຂອງສິ່ງຂອງ (ຜູ້ທີ່ເພີ່ມເຂົ້າລະບົບ) ທີ່ປ່ຽນເປັນສິ່ງຂອງສ່ວນຕົວໄດ້.";

    // ล้างตำแหน่งที่แสดงอยู่ก่อน
    itemLocationsContainer.replaceChildren();

    // โหลดตำแหน่งเดิมของสิ่งของ
    const savedLocations = item.storageLocations || [];

    savedLocations.forEach(function (entry) {
        addItemLocationRow(
            entry.locationId,
            entry.quantity
        );
    });

    itemFormTitle.textContent = "แก้ไขสิ่งของ";
    itemSubmitBtn.textContent = "บันทึกการแก้ไข";

    itemDialog.showModal();
    itemName.focus();
}



// 10. เริ่มต้นแสดงรายการ



    
/* =========================
   LOCATION SYSTEM
========================= */

const LOCATION_KEY = "homeStorageLocationsV1";

const addLocationBtn = document.getElementById("addLocationBtn");
const locationDialog = document.getElementById("locationDialog");
const locationForm = document.getElementById("locationForm");
const locationName = document.getElementById("locationName");
const locationType = document.getElementById("locationType");
const locationParent = document.getElementById("locationParent");
const locationsGrid = document.getElementById("locationsGrid");

const closeLocationDialog =
    document.getElementById("closeLocationDialog");

const cancelLocationBtn =
    document.getElementById("cancelLocationBtn");


function editLocation(id) {
    const location = locations.find(function (item) {
        return item.id === id;
    });

    if (!location) {
        alert("ไม่พบตำแหน่งที่ต้องการแก้ไข");
        return;
    }

    editingLocationId = id;

    locationForm.reset();
    updateLocationParents();

    locationName.value = location.name;
    locationType.value = location.type;
    updateLocationParents();

    locationParent.value = location.parentId || "";

    locationFormTitle.textContent = "แก้ไขตำแหน่ง";
    locationSubmitBtn.textContent = "บันทึกการแก้ไข";

    locationDialog.showModal();
    locationName.focus();
}



async function deleteLocation(id) {
    const location = locations.find(function (item) {
        return item.id === id;
    });

    if (!location) {
        alert("ไม่พบตำแหน่งที่ต้องการลบ");
        return;
    }

    // ตรวจสอบว่ามีตำแหน่งลูกหรือไม่
    const hasChildren = locations.some(function (item) {
        return item.parentId === id;
    });

    if (hasChildren) {
        alert(
            "ไม่สามารถลบตำแหน่งนี้ได้\n" +
            "กรุณาจัดการตำแหน่งที่อยู่ภายในก่อน"
        );
        return;
    }

    const confirmed = confirm(
        `ต้องการลบตำแหน่ง "${location.name}" ใช่หรือไม่?`
    );

    if (!confirmed) {
        return;
    }

    try {
        const response = await fetch(
            `api/locations.php?id=${encodeURIComponent(id)}`,
            {
                method: "DELETE"
            }
        );

        const result = await response.json();

        if (!response.ok) {
            alert(result.error || "ลบตำแหน่งไม่สำเร็จ");
            return;
        }

        // อัปเดตข้อมูลใน JavaScript หลังจาก API ลบสำเร็จ
        locations = locations.filter(function (item) {
            return item.id !== id;
        });
        await loadReportsFromAPI();

        renderLocations();

        alert("ลบตำแหน่งสำเร็จ");

    } catch (error) {
        console.error(error);
        alert("ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ได้");
    }
}


    
// โหลดข้อมูลเก่าจาก localStorage
function loadLocations() {
    try {
        const saved = localStorage.getItem(LOCATION_KEY);
        const data = saved ? JSON.parse(saved) : [];
        return Array.isArray(data) ? data : [];
    } catch (error) {
        console.error("โหลดตำแหน่งไม่สำเร็จ", error);
        return [];
    }
}

let locations = [];
let editingLocationId = null;
async function loadLocationsFromAPI() {
    try {
        const response = await fetch(
            "api/locations.php"
        );

        if (!response.ok) {
            throw new Error("โหลดตำแหน่งไม่สำเร็จ");
        }

        locations = await response.json();

    } catch (error) {
        console.error(error);
        alert("ไม่สามารถโหลดตำแหน่งจากฐานข้อมูลได้");
    }
}
const locationFormTitle =
    locationForm.querySelector(".form-heading h2");

const locationSubmitBtn =
    locationForm.querySelector('button[type="submit"]');

// แสดงตำแหน่งทั้งหมด


function renderLocations() {
    locationsGrid.replaceChildren();

    if (locations.length === 0) {
        const message = document.createElement("p");
        message.className = "empty-message";
        message.textContent = "ยังไม่มีตำแหน่งจัดเก็บ";
        locationsGrid.appendChild(message);
        return;
    }

    const typeNames = {
        house: "บ้าน",
        room: "ห้อง",
        cabinet: "ตู้",
        shelf: "ชั้น",
        box: "กล่อง"
    };

    const typeIcons = {
        house: "🏠",
        room: "🚪",
        cabinet: "🗄️",
        shelf: "📚",
        box: "📦"
    };

    // สร้างการ์ดตำแหน่งและตำแหน่งลูก
    function createLocationNode(location) {
        const branch = document.createElement("div");
        branch.className = "location-tree-branch";

        const card = document.createElement("div");
        card.className = "location-card";

        const info = document.createElement("div");
        info.className = "location-info";

        const title = document.createElement("h3");
        title.textContent =
            (typeIcons[location.type] || "📍") + " " + location.name;

        const type = document.createElement("p");
        type.textContent =
            "ประเภท: " + (typeNames[location.type] || "อื่น ๆ");

        info.append(title, type);

        const actions = document.createElement("div");
        actions.className = "item-actions";

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "btn-edit";
        editBtn.textContent = "แก้ไข";
        editBtn.addEventListener("click", function () {
            editLocation(location.id);
        });

        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.className = "btn-delete";
        deleteBtn.textContent = "ลบ";
        deleteBtn.addEventListener("click", function () {
            deleteLocation(location.id);
        });

        actions.append(editBtn, deleteBtn);
        card.append(info, actions);
        branch.appendChild(card);

        // ค้นหาตำแหน่งลูกของตำแหน่งนี้
        const children = locations.filter(function (item) {
            return item.parentId === location.id;
        });

        if (children.length > 0) {
            const childContainer = document.createElement("div");
            childContainer.className = "location-tree-children";

            children.forEach(function (child) {
                childContainer.appendChild(createLocationNode(child));
            });

            branch.appendChild(childContainer);
        }

        return branch;
    }

    // แสดงบ้านเป็นระดับบนสุด
    const houses = locations.filter(function (location) {
        return location.type === "house";
    });

    houses.forEach(function (house) {
        locationsGrid.appendChild(createLocationNode(house));
    });

    // แสดงตำแหน่งเก่าที่ไม่มีบ้านหรือตำแหน่งแม่
    // เพื่อไม่ให้ข้อมูลเดิมหายไปจากหน้าจอ
    const orphanLocations = locations.filter(function (location) {
        return location.type !== "house" &&
            (!location.parentId ||
            !locations.some(function (item) {
                return item.id === location.parentId;
            }));
    });

    if (orphanLocations.length > 0) {
        const oldTitle = document.createElement("h3");
        oldTitle.textContent = "ตำแหน่งที่ยังไม่ได้จัดเข้าบ้าน";
        locationsGrid.appendChild(oldTitle);

        orphanLocations.forEach(function (location) {
            locationsGrid.appendChild(createLocationNode(location));
        });
    }
}




function updateLocationParents() {
    locationParent.replaceChildren();

    const defaultOption = document.createElement("option");
    defaultOption.value = "";
    defaultOption.textContent = locationType.value === "house"
        ? "ไม่มี (บ้านระดับบนสุด)"
        : "เลือกตำแหน่งแม่";
    locationParent.appendChild(defaultOption);

    const typeNames = {
        house: "บ้าน",
        room: "ห้อง",
        cabinet: "ตู้",
        shelf: "ชั้น",
        box: "กล่อง"
    };

    const parentTypes = {
        house: [],
        room: ["house"],
        cabinet: ["room"],
        shelf: ["cabinet"],
        box: ["shelf"]
    };

    const allowedTypes = parentTypes[locationType.value] || [];

    locations
        .filter(function (location) {
            return allowedTypes.includes(location.type);
        })
        .forEach(function (location) {
            const option = document.createElement("option");
            option.value = location.id;
            option.textContent =
                location.name + " (" + typeNames[location.type] + ")";

            locationParent.appendChild(option);
        });
}


// เปิดฟอร์ม
addLocationBtn.addEventListener("click", function () {
    editingLocationId = null;

    locationForm.reset();
    updateLocationParents();

    locationFormTitle.textContent = "เพิ่มตำแหน่งใหม่";
    locationSubmitBtn.textContent = "บันทึกตำแหน่ง";

    locationDialog.showModal();
    locationName.focus();
});

locationType.addEventListener("change", updateLocationParents);

// ปิดฟอร์ม
closeLocationDialog.addEventListener("click", function () {
    locationDialog.close();
});

cancelLocationBtn.addEventListener("click", function () {
    locationDialog.close();
});

// บันทึกตำแหน่ง

locationForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const name = locationName.value.trim();
    const type = locationType.value;
    const parentId = locationParent.value || null;

    if (!name) {
        alert("กรุณากรอกชื่อตำแหน่ง");
        return;
    }

    
const allowedParents = {
    house: [],
    room: ["house"],
    cabinet: ["room"],
    shelf: ["cabinet"],
    box: ["shelf"]
};

const parent = locations.find(function (location) {
    return location.id === parentId;
});

if (type === "house") {
    if (parentId) {
        alert("บ้านต้องเป็นตำแหน่งระดับบนสุด");
        return;
    }
} else {
    if (!parentId) {
        alert("กรุณาเลือกตำแหน่งแม่");
        return;
    }

    if (
        !parent ||
        !allowedParents[type] ||
        !allowedParents[type].includes(parent.type)
    ) {
        alert("ตำแหน่งแม่ไม่ถูกต้อง");
        return;
    }
}


    // ตรวจสอบชื่อซ้ำ โดยไม่นับรายการที่กำลังแก้ไข
    const duplicate = locations.some(function (item) {
        return (
            item.id !== editingLocationId &&
            item.name.trim().toLowerCase() === name.toLowerCase() &&
            item.type === type &&
            (item.parentId || null) === parentId
        );
    });

    if (duplicate) {
        alert("มีตำแหน่งชื่อนี้อยู่แล้วในตำแหน่งแม่เดียวกัน");
        return;
    }

    if (editingLocationId === null) {
    // เพิ่มตำแหน่งใหม่ผ่าน API
    try {
        const response = await fetch("api/locations.php", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                name: name,
                type: type,
                parentId: parentId
            })
        });

        const result = await response.json();

        if (!response.ok) {
            alert(result.error || "เพิ่มตำแหน่งไม่สำเร็จ");
            return;
        }

        // รับข้อมูลตำแหน่งที่ MySQL สร้างให้
        locations.push(result.location);
        await loadReportsFromAPI();

        renderLocations();
        locationDialog.close();
        editingLocationId = null;

        return;

    } catch (error) {
        console.error(error);
        alert("ไม่สามารถเชื่อมต่อ API ได้");
        return;
    }

} else {
    // แก้ไขตำแหน่งเดิมผ่าน API
    const existing = locations.find(
        item => item.id === editingLocationId
    );

    if (!existing) {
        alert("ไม่พบตำแหน่งที่ต้องการแก้ไข");
        return;
    }

    try {
        const response = await fetch("api/locations.php", {
            method: "PUT",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                id: editingLocationId,
                name: name,
                type: type,
                parentId: parentId
            })
        });

        const result = await response.json();

        if (!response.ok) {
            alert(result.error || "แก้ไขตำแหน่งไม่สำเร็จ");
            return;
        }

        // อัปเดตข้อมูลในหน้าเว็บ
        locations = locations.map(function (item) {
            if (item.id !== editingLocationId) {
                return item;
            }

            return {
                ...item,
                name: name,
                type: type,
                parentId: parentId
            };
        });
        await loadReportsFromAPI();

        renderLocations();
        locationDialog.close();
        editingLocationId = null;

        return;

    } catch (error) {
        console.error(error);
        alert("ไม่สามารถเชื่อมต่อ API ได้");
        return;
    }
}

});


/* =========================
   MEMBER MANAGEMENT
========================= */
const manageMembersBtn = document.getElementById("manageMembersBtn");
const membersDialog = document.getElementById("membersDialog");
const closeMembersDialog = document.getElementById("closeMembersDialog");
const memberForm = document.getElementById("memberForm");
const memberNameInput = document.getElementById("memberNameInput");
const memberFormError = document.getElementById("memberFormError");
const saveMemberBtn = document.getElementById("saveMemberBtn");
const cancelMemberEditBtn = document.getElementById("cancelMemberEditBtn");
const membersList = document.getElementById("membersList");

let members = [];
let editingMemberId = null;

// The active member is the logged-in user (verified on the server by session + PIN).
function getSelectedMemberId() {
    return currentUser ? Number(currentUser.id) : null;
}

async function loadMembersFromAPI() {
    const response = await fetch("api/members.php");
    if (!response.ok) {
        throw new Error("ໂຫຼດຂໍ້ມູນສະມາຊິກບໍ່ສຳເລັດ");
    }
    members = await response.json();
    const me = currentUser && members.find(member => Number(member.id) === Number(currentUser.id));
    if (me && me.name !== currentUser.name) {
        currentUser.name = me.name;
        applyUserToUI();
    }
}

function resetMemberForm() {
    editingMemberId = null;
    memberForm.reset();
    memberFormError.hidden = true;
    memberFormError.textContent = "";
    saveMemberBtn.textContent = "+ ເພີ່ມສະມາຊິກ";
    cancelMemberEditBtn.hidden = true;
}

async function updateMember(payload) {
    const response = await fetch("api/members.php", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "ບັນທຶກບໍ່ສຳເລັດ");
    await refreshMembers();
}

function renderMembersList() {
    membersList.replaceChildren();
    if (members.length === 0) {
        const empty = document.createElement("p");
        empty.className = "empty-message";
        empty.textContent = "ຍັງບໍ່ມີສະມາຊິກ ກະລຸນາເພີ່ມຊື່ກ່ອນ";
        membersList.appendChild(empty);
        return;
    }

    members.forEach(member => {
        const active = Number(member.isActive) === 1;
        const isAdmin = member.role === "admin";
        const hasPin = Number(member.hasPin) === 1;
        const isSelf = currentUser && Number(member.id) === Number(currentUser.id);

        const row = document.createElement("div");
        row.className = "member-row" + (active ? "" : " inactive");

        const info = document.createElement("div");
        info.className = "member-row-info";
        const name = document.createElement("div");
        name.className = "member-row-name";
        name.textContent = member.name;
        if (isAdmin) {
            const badge = document.createElement("span");
            badge.className = "role-badge";
            badge.textContent = "admin";
            name.append(" ", badge);
        }
        const status = document.createElement("div");
        status.className = "member-row-status";
        const notes = [active ? "ໃຊ້ງານຢູ່" : "ປິດການໃຊ້ງານ"];
        if (active && !hasPin) notes.push("ຍັງບໍ່ໄດ້ຕັ້ງ PIN");
        if (isSelf) notes.push("ບັນຊີຂອງເຈົ້າ");
        status.textContent = notes.join(" · ");
        info.append(name, status);

        const actions = document.createElement("div");
        actions.className = "member-row-actions";
        const addAction = (label, className, handler) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = className;
            button.textContent = label;
            button.addEventListener("click", async () => {
                try { await handler(); } catch (error) { alert(error.message); }
            });
            actions.appendChild(button);
        };

        addAction("ແກ້ໄຂຊື່", "btn-secondary", () => {
            editingMemberId = Number(member.id);
            memberNameInput.value = member.name;
            saveMemberBtn.textContent = "ບັນທຶກການແກ້ໄຂ";
            cancelMemberEditBtn.hidden = false;
            memberFormError.hidden = true;
            memberNameInput.focus();
        });

        if (active && !isSelf) {
            addAction(isAdmin ? "ປ່ຽນເປັນສະມາຊິກທົ່ວໄປ" : "ຕັ້ງເປັນ admin", "btn-secondary", async () => {
                const next = isAdmin ? "member" : "admin";
                const text = isAdmin ? "ຖອດສິດ admin ຂອງ" : "ໃຫ້ສິດ admin ແກ່";
                if (!confirm(`ຕ້ອງການ${text} “${member.name}” ຫຼືບໍ່?`)) return;
                await updateMember({ id: Number(member.id), role: next });
            });
            if (hasPin) {
                addAction("ຣີເຊັດ PIN", "btn-secondary", async () => {
                    if (!confirm(`ຣີເຊັດ PIN ຂອງ “${member.name}” ຫຼືບໍ່?\nລາວຈະຕ້ອງຕັ້ງ PIN ໃໝ່ຕອນເຂົ້າສູ່ລະບົບຄັ້ງຕໍ່ໄປ.`)) return;
                    await updateMember({ id: Number(member.id), resetPin: true });
                });
            }
        }

        if (!isSelf) {
            addAction(active ? "ປິດໃຊ້ງານ" : "ເປີດໃຊ້ງານ", active ? "btn-delete" : "btn-primary", async () => {
                const actionText = active ? "ປິດການໃຊ້ງານ" : "ເປີດການໃຊ້ງານ";
                if (!confirm(`ຕ້ອງການ${actionText}ສະມາຊິກ “${member.name}” ຫຼືບໍ່?\nປະຫວັດເກົ່າຈະຍັງຄົງຢູ່.`)) return;
                await updateMember({ id: Number(member.id), isActive: !active });
            });
        }

        row.append(info, actions);
        membersList.appendChild(row);
    });
}

async function refreshMembers() {
    await loadMembersFromAPI();
    renderMembersList();
    renderHistoryMembers();
}

manageMembersBtn.addEventListener("click", async () => {
    resetMemberForm();
    try {
        await refreshMembers();
        membersDialog.showModal();
        memberNameInput.focus();
    } catch (error) {
        alert(error.message);
    }
});

function closeMembersDialogAndReset() {
    membersDialog.close();
    resetMemberForm();
}
closeMembersDialog.addEventListener("click", closeMembersDialogAndReset);
cancelMemberEditBtn.addEventListener("click", resetMemberForm);

memberForm.addEventListener("submit", async event => {
    event.preventDefault();
    const name = memberNameInput.value.trim();
    if (!name) return;

    const isEditing = editingMemberId !== null;
    const payload = isEditing ? { id: editingMemberId, name } : { name };
    try {
        const response = await fetch("api/members.php", {
            method: isEditing ? "PUT" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "ບັນທຶກສະມາຊິກບໍ່ສຳເລັດ");

        await refreshMembers();
        resetMemberForm();
    } catch (error) {
        memberFormError.textContent = error.message;
        memberFormError.hidden = false;
    }
});

/* =========================
   REPORTS & LIVE DASHBOARD
========================= */
const reportNumber = value => Number(value || 0).toLocaleString("lo-LA");

function renderReportRows(containerId, rows, labelKey, emptyText) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.replaceChildren();
    if (!rows || rows.length === 0) {
        const empty = document.createElement("p");
        empty.className = "empty-message";
        empty.textContent = emptyText;
        container.appendChild(empty);
        return;
    }
    const max = Math.max(...rows.map(row => Number(row.quantity || 0)), 1);
    rows.forEach(row => {
        const item = document.createElement("div");
        item.className = "report-row";
        const top = document.createElement("div");
        top.className = "report-row-top";
        const label = document.createElement("span");
        label.textContent = row[labelKey] || "ບໍ່ລະບຸ";
        const value = document.createElement("strong");
        value.textContent = `${reportNumber(row.quantity)} ຊິ້ນ`;
        top.append(label, value);
        const track = document.createElement("div");
        track.className = "report-bar-track";
        const bar = document.createElement("div");
        bar.className = "report-bar";
        bar.style.width = `${Math.max(0, Math.min(100, Number(row.quantity || 0) / max * 100))}%`;
        track.appendChild(bar);
        const meta = document.createElement("small");
        meta.textContent = `${reportNumber(row.records)} ລາຍການ`;
        item.append(top, track, meta);
        container.appendChild(item);
    });
}

async function loadReportsFromAPI() {
    const refreshButton = document.getElementById("refreshReportsBtn");
    if (refreshButton) refreshButton.disabled = true;
    try {
        const response = await fetch("api/reports.php", { cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "ໂຫຼດລາຍງານບໍ່ສຳເລັດ");

        const summary = result.summary || {};
        const setText = (id, value) => {
            const element = document.getElementById(id);
            if (element) element.textContent = reportNumber(value);
        };
        setText("dashboardTotalQuantity", summary.totalQuantity);
        setText("dashboardAvailableQuantity", summary.availableQuantity);
        setText("dashboardUnknownQuantity", summary.unknownQuantity);
        setText("reportTotalQuantity", summary.totalQuantity);
        setText("reportTotalRecords", summary.totalRecords);
        setText("reportAvailableQuantity", summary.availableQuantity);
        setText("reportUnknownQuantity", summary.unknownQuantity);
        setText("reportCategoryCount", (result.byCategory || []).length);
        const recordsLabel = document.getElementById("reportTotalRecords");
        if (recordsLabel) recordsLabel.textContent = `${reportNumber(summary.totalRecords)} ລາຍການ`;

        renderReportRows("reportCategories", result.byCategory, "category", "ຍັງບໍ່ມີຂໍ້ມູນໝວດໝູ່");
        renderReportRows("reportStatuses", result.byStatus, "statusLabel", "ຍັງບໍ່ມີຂໍ້ມູນສະຖານະ");
        renderReportRows("reportLocations", result.byLocation, "location", "ຍັງບໍ່ມີຂໍ້ມູນບ່ອນຈັດເກັບ");
        const updated = document.getElementById("reportUpdatedAt");
        if (updated) updated.textContent = `ອັບເດດລ່າສຸດ: ${new Date().toLocaleString("lo-LA")}`;
    } catch (error) {
        console.error("Load reports failed:", error);
        ["reportCategories", "reportStatuses", "reportLocations"].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.textContent = error.message;
        });
        const updated = document.getElementById("reportUpdatedAt");
        if (updated) updated.textContent = "ບໍ່ສາມາດໂຫຼດລາຍງານໄດ້";
    } finally {
        if (refreshButton) refreshButton.disabled = false;
    }
}

const refreshReportsBtn = document.getElementById("refreshReportsBtn");
if (refreshReportsBtn) refreshReportsBtn.addEventListener("click", loadReportsFromAPI);

// =========================
// BORROW & RETURN + WEB NOTIFICATIONS
// =========================
const borrowedList = document.getElementById("borrowedList");
const notificationList = document.getElementById("notificationList");
const notificationCount = document.getElementById("notificationCount");
const notificationNavCount = document.getElementById("notificationNavCount");
const refreshBorrowedBtn = document.getElementById("refreshBorrowedBtn");

function parseLocalDate(value) {
    if (!value) return null;
    const date = new Date(String(value).replace(" ", "T"));
    return Number.isNaN(date.getTime()) ? null : date;
}

function getBorrowAge(record) {
    const borrowedAt = parseLocalDate(record.borrowedAt);
    if (!borrowedAt) return { hours: 0, due: false, label: "—" };
    const milliseconds = Math.max(0, Date.now() - borrowedAt.getTime());
    const hours = Math.floor(milliseconds / 3600000);
    const days = Math.floor(hours / 24);
    const remainingHours = hours % 24;
    return {
        hours,
        due: milliseconds >= 24 * 3600000,
        label: days > 0 ? `${days} ວັນ ${remainingHours} ຊົ່ວໂມງ` : `${hours} ຊົ່ວໂມງ`
    };
}

function createBorrowRecordCard(record, overdue = false) {
    const card = document.createElement("article");
    card.className = overdue ? "borrow-record-card overdue" : "borrow-record-card";
    const main = document.createElement("div");
    main.className = "borrow-record-main";
    const title = document.createElement("h3");
    title.textContent = record.itemName || `ລາຍການ ${record.itemId}`;
    const meta = document.createElement("p");
    meta.textContent = `ຜູ້ນຳໃຊ້: ${record.borrowerName} · ເລີ່ມ: ${formatHistoryDate(record.borrowedAt)}`;
    const age = document.createElement("small");
    const ageInfo = getBorrowAge(record);
    age.textContent = overdue ? `ຄ້າງຄືນ ${ageInfo.label}` : `ນຳໃຊ້ມາແລ້ວ ${ageInfo.label}`;
    main.append(title, meta, age);
    const action = document.createElement("div");
    action.className = "borrow-record-action";
    const badge = document.createElement("span");
    badge.className = overdue ? "notification-status overdue" : "notification-status";
    badge.textContent = overdue ? "ຄົບກຳນົດ 24 ຊມ." : "ກຳລັງໃຊ້ງານ";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn-return";
    button.textContent = "ເອົາມາຄືນ";
    button.addEventListener("click", () => handleBorrowAction(record.itemId, "return"));
    action.append(badge, button);
    card.append(main, action);
    return card;
}

function renderBorrowViews() {
    const active = borrowRecords.filter(record => !record.returnedAt);
    const overdue = active.filter(record => getBorrowAge(record).due);
    if (borrowedList) {
        borrowedList.replaceChildren();
        if (!active.length) {
            const empty = document.createElement("p"); empty.className = "empty-message"; empty.textContent = "ບໍ່ມີລາຍການກຳລັງນຳໃຊ້"; borrowedList.appendChild(empty);
        } else active.forEach(record => borrowedList.appendChild(createBorrowRecordCard(record, getBorrowAge(record).due)));
    }
    if (notificationList) {
        notificationList.replaceChildren();
        if (!overdue.length) {
            const empty = document.createElement("p"); empty.className = "empty-message"; empty.textContent = "ຍັງບໍ່ມີລາຍການຄົບກຳນົດຄືນ 🎉"; notificationList.appendChild(empty);
        } else overdue.forEach(record => notificationList.appendChild(createBorrowRecordCard(record, true)));
    }
    if (notificationCount) notificationCount.textContent = String(overdue.length);
    if (notificationNavCount) notificationNavCount.textContent = String(overdue.length);
    const dashboardBorrowed = document.getElementById("dashboardBorrowedRecords");
    if (dashboardBorrowed) dashboardBorrowed.textContent = String(active.length);
}

async function loadBorrowRecords() {
    const response = await fetch("api/borrow.php", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "ໂຫຼດລາຍການນຳໃຊ້ບໍ່ສຳເລັດ");
    borrowRecords = result.records || [];
    activeBorrowByItem = new Map(borrowRecords.filter(record => !record.returnedAt).map(record => [String(record.itemId), record]));
    renderBorrowViews();
    if (typeof refreshInventory === "function") refreshInventory();
}

async function handleBorrowAction(itemId, action) {
    if (!getSelectedMemberId()) {
        showLogin("ກະລຸນາເຂົ້າສູ່ລະບົບກ່ອນ");
        return;
    }
    const item = items.find(entry => String(entry.id) === String(itemId));
    const verb = action === "borrow" ? "ເອົາໄປໃຊ້ງານ" : "ເອົາມາຄືນ";
    if (!confirm(`ຢືນຢັນ${verb} “${item ? item.name : itemId}” ຫຼືບໍ?`)) return;
    try {
        const response = await fetch("api/borrow.php", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ itemId, action })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "ບັນທຶກບໍ່ສຳເລັດ");
        await loadBorrowRecords();
        await loadActivityHistory();
        alert(result.message || "ບັນທຶກສຳເລັດ");
    } catch (error) { alert(error.message); }
}

if (refreshBorrowedBtn) refreshBorrowedBtn.addEventListener("click", async () => {
    try { await loadBorrowRecords(); } catch (error) { alert(error.message); }
});

// ກວດລາຍການຢືມ-ຄືນຈາກ Database ແລະ ຄຳນວນຄົບ 24 ຊົ່ວໂມງທຸກນາທີ ໃນຂະນະທີ່ເປີດໜ້າ Web ຢູ່
setInterval(() => {
    loadBorrowRecords().catch(error => console.error("Refresh borrow records failed:", error));
}, 60000);

// =========================
// ACTIVITY HISTORY
// =========================
const historyTableBody = document.getElementById("historyTableBody");
const historySearch = document.getElementById("historySearch");
const historyAction = document.getElementById("historyAction");
const historyMember = document.getElementById("historyMember");
const historyCount = document.getElementById("historyCount");
const recentActivityList = document.getElementById("recentActivityList");
const refreshHistoryBtn = document.getElementById("refreshHistoryBtn");
let historySearchTimer = null;

function formatHistoryDate(value) {
    if (!value) return "—";
    const date = new Date(String(value).replace(" ", "T"));
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString("lo-LA", {
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit"
    });
}

function getHistoryActionLabel(action) {
    return ({ create: "ເພີ່ມສິ່ງຂອງ", update: "ແກ້ໄຂສິ່ງຂອງ", delete: "ລຶບສິ່ງຂອງ", borrow: "ເອົາໄປໃຊ້ງານ", return: "ເອົາມາຄືນ" })[action] || action || "ອື່ນໆ";
}

function renderHistoryMembers() {
    if (!historyMember) return;
    const selected = historyMember.value;
    historyMember.replaceChildren();
    const all = document.createElement("option");
    all.value = "";
    all.textContent = "ສະມາຊິກທັງໝົດ";
    historyMember.appendChild(all);
    members.forEach(member => {
        const option = document.createElement("option");
        option.value = String(member.id);
        option.textContent = member.name + (Number(member.isActive) === 1 ? "" : " (ປິດໃຊ້ງານ)");
        historyMember.appendChild(option);
    });
    historyMember.value = selected;
}

function renderRecentActivities(rows) {
    if (!recentActivityList) return;
    recentActivityList.replaceChildren();
    if (!rows.length) {
        const empty = document.createElement("p");
        empty.className = "empty-message";
        empty.textContent = "ຍັງບໍ່ມີກິດຈະກຳ";
        recentActivityList.appendChild(empty);
        return;
    }
    rows.slice(0, 5).forEach(activity => {
        const row = document.createElement("article");
        row.className = "activity-item";
        const icon = document.createElement("div");
        icon.className = "activity-icon " + (activity.action === "create" ? "green" : activity.action === "delete" ? "orange" : "purple");
        icon.textContent = activity.action === "create" ? "+" : activity.action === "delete" ? "×" : "✎";
        const details = document.createElement("div");
        details.className = "activity-details";
        const title = document.createElement("h3");
        title.textContent = activity.description || getHistoryActionLabel(activity.action);
        const meta = document.createElement("p");
        meta.textContent = `${activity.memberName} · ${formatHistoryDate(activity.createdAt)}`;
        details.append(title, meta);
        row.append(icon, details);
        recentActivityList.appendChild(row);
    });
}

function renderHistoryTable(rows) {
    historyTableBody.replaceChildren();
    if (!rows.length) {
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 5;
        td.className = "history-empty";
        td.textContent = "ບໍ່ພົບປະຫວັດກິດຈະກຳ";
        tr.appendChild(td);
        historyTableBody.appendChild(tr);
        historyCount.textContent = "ພົບ 0 ລາຍການ";
        updateHistorySelection();
        return;
    }

    rows.forEach(activity => {
        const tr = document.createElement("tr");
        const selectCell = document.createElement("td");
        selectCell.className = "history-select-col";
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.className = "history-row-check";
        checkbox.value = String(activity.id);
        checkbox.setAttribute("aria-label", "ເລືອກລາຍການນີ້");
        selectCell.appendChild(checkbox);
        const date = document.createElement("td");
        date.textContent = formatHistoryDate(activity.createdAt);
        const member = document.createElement("td");
        member.textContent = activity.memberName || "ບໍ່ລະບຸສະມາຊິກ";
        const actionCell = document.createElement("td");
        const badge = document.createElement("span");
        badge.className = "history-action " + (activity.action || "");
        badge.textContent = getHistoryActionLabel(activity.action);
        actionCell.appendChild(badge);
        const description = document.createElement("td");
        description.textContent = activity.description || activity.itemName || "—";
        tr.append(selectCell, date, member, actionCell, description);
        historyTableBody.appendChild(tr);
    });
    historyCount.textContent = `ສະແດງ ${rows.length} ລາຍການຫຼ້າສຸດ`;
    updateHistorySelection();
}

async function loadActivityHistory() {
    if (!historyTableBody) return;
    const params = new URLSearchParams({ limit: "200" });
    if (historySearch.value.trim()) params.set("q", historySearch.value.trim());
    if (historyAction.value) params.set("action", historyAction.value);
    if (historyMember.value) params.set("memberId", historyMember.value);

    try {
        const response = await fetch(`api/history.php?${params.toString()}`);
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "ໂຫຼດປະຫວັດບໍ່ສຳເລັດ");
        renderHistoryTable(result.activities || []);
        if (!historySearch.value && !historyAction.value && !historyMember.value) {
            renderRecentActivities(result.activities || []);
        }
    } catch (error) {
        console.error("Load activity history failed:", error);
        historyTableBody.replaceChildren();
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 5;
        td.className = "history-empty";
        td.textContent = error.message;
        tr.appendChild(td);
        historyTableBody.appendChild(tr);
        if (recentActivityList) recentActivityList.textContent = error.message;
    }
}

if (historySearch) historySearch.addEventListener("input", () => {
    clearTimeout(historySearchTimer);
    historySearchTimer = setTimeout(loadActivityHistory, 250);
});
if (historyAction) historyAction.addEventListener("change", loadActivityHistory);
if (historyMember) historyMember.addEventListener("change", loadActivityHistory);

// Clear activity history (admin only; the server enforces this too)
const clearHistoryBtn = document.getElementById("clearHistoryBtn");
const clearHistoryDialog = document.getElementById("clearHistoryDialog");
const clearHistoryForm = document.getElementById("clearHistoryForm");
const clearHistoryCount = document.getElementById("clearHistoryCount");
const clearHistoryError = document.getElementById("clearHistoryError");
const confirmClearHistoryBtn = document.getElementById("confirmClearHistoryBtn");

// Delete only the ticked history rows (admin only)
const historySelectAll = document.getElementById("historySelectAll");
const historyBulkBar = document.getElementById("historyBulkBar");
const historyBulkCount = document.getElementById("historyBulkCount");
const deleteSelectedHistoryBtn = document.getElementById("deleteSelectedHistoryBtn");

function checkedHistoryIds() {
    return [...document.querySelectorAll("#historyTableBody .history-row-check:checked")].map(box => Number(box.value));
}

function updateHistorySelection() {
    if (!historyBulkBar) return;
    const boxes = [...document.querySelectorAll("#historyTableBody .history-row-check")];
    const checked = boxes.filter(box => box.checked).length;
    historyBulkBar.hidden = checked === 0;
    historyBulkCount.textContent = `ເລືອກແລ້ວ ${checked} ລາຍການ`;
    historySelectAll.checked = boxes.length > 0 && checked === boxes.length;
    historySelectAll.indeterminate = checked > 0 && checked < boxes.length;
}

async function refreshRecentActivities() {
    try {
        const response = await fetch("api/history.php?limit=5");
        const result = await response.json();
        if (response.ok) renderRecentActivities(result.activities || []);
    } catch (error) {
        console.error("Refresh recent activity failed:", error);
    }
}

if (historySelectAll) {
    historySelectAll.addEventListener("change", () => {
        document.querySelectorAll("#historyTableBody .history-row-check").forEach(box => { box.checked = historySelectAll.checked; });
        updateHistorySelection();
    });
    historyTableBody.addEventListener("change", event => {
        if (event.target.classList.contains("history-row-check")) updateHistorySelection();
    });
    document.getElementById("clearSelectionBtn").addEventListener("click", () => {
        document.querySelectorAll("#historyTableBody .history-row-check").forEach(box => { box.checked = false; });
        updateHistorySelection();
    });
    deleteSelectedHistoryBtn.addEventListener("click", async () => {
        const ids = checkedHistoryIds();
        if (ids.length === 0) return;
        if (!confirm(`ລົບປະຫວັດກິດຈະກຳທີ່ເລືອກ ${ids.length} ລາຍການ ແທ້ບໍ?\nການລົບນີ້ບໍ່ສາມາດກູ້ຄືນໄດ້.`)) return;
        deleteSelectedHistoryBtn.disabled = true;
        try {
            const response = await fetch("api/history.php", {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ mode: "selected", ids })
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || "ລົບປະຫວັດບໍ່ສຳເລັດ");
            await Promise.all([loadActivityHistory(), refreshRecentActivities()]);
            alert(`ລົບປະຫວັດແລ້ວ ${result.deleted} ລາຍການ`);
        } catch (error) {
            alert(error.message);
        } finally {
            deleteSelectedHistoryBtn.disabled = false;
        }
    });
}

function selectedClearMode() {
    return clearHistoryForm.elements.clearMode.value;
}

function updateClearHistoryChoice() {
    clearHistoryCount.disabled = selectedClearMode() !== "latest";
}

function closeClearHistoryDialog() {
    clearHistoryDialog.close();
    clearHistoryForm.reset();
    clearHistoryError.hidden = true;
    updateClearHistoryChoice();
}

if (clearHistoryBtn) {
    clearHistoryBtn.addEventListener("click", () => {
        clearHistoryForm.reset();
        clearHistoryError.hidden = true;
        updateClearHistoryChoice();
        clearHistoryDialog.showModal();
    });
    clearHistoryForm.addEventListener("change", updateClearHistoryChoice);
    document.getElementById("closeClearHistoryDialog").addEventListener("click", closeClearHistoryDialog);
    document.getElementById("cancelClearHistoryBtn").addEventListener("click", closeClearHistoryDialog);

    clearHistoryForm.addEventListener("submit", async event => {
        event.preventDefault();
        const mode = selectedClearMode();
        const count = Number(clearHistoryCount.value);
        const question = mode === "all"
            ? "ລົບປະຫວັດກິດຈະກຳ “ທັງໝົດ” ແທ້ບໍ?\nການລົບນີ້ບໍ່ສາມາດກູ້ຄືນໄດ້."
            : `ລົບປະຫວັດກິດຈະກຳ ${count} ລາຍການຫຼ້າສຸດ ແທ້ບໍ?\nການລົບນີ້ບໍ່ສາມາດກູ້ຄືນໄດ້.`;
        if (!confirm(question)) return;

        confirmClearHistoryBtn.disabled = true;
        clearHistoryError.hidden = true;
        try {
            const response = await fetch("api/history.php", {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(mode === "all" ? { mode } : { mode, count })
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || "ລົບປະຫວັດບໍ່ສຳເລັດ");
            closeClearHistoryDialog();
            // reset the filters so the table and the dashboard "recent activity" both show the new state
            historySearch.value = "";
            historyAction.value = "";
            historyMember.value = "";
            await loadActivityHistory();
            alert(`ລົບປະຫວັດແລ້ວ ${result.deleted} ລາຍການ`);
        } catch (error) {
            clearHistoryError.textContent = error.message;
            clearHistoryError.hidden = false;
        } finally {
            confirmClearHistoryBtn.disabled = false;
        }
    });
}
if (refreshHistoryBtn) refreshHistoryBtn.addEventListener("click", loadActivityHistory);

// ເລີ່ມຕົ້ນໂຫຼດຂໍ້ມູນ
async function initApp() {
    try {
        await loadMembersFromAPI();
        renderHistoryMembers();
    } catch (error) {
        console.error(error);
        alert("ບໍ່ສາມາດໂຫຼດລາຍຊື່ສະມາຊິກໄດ້");
    }
    await loadLocationsFromAPI();
    await loadItemsFromAPI();
    renderLocations();
    try { await loadBorrowRecords(); } catch (error) { console.error("Load borrow records failed:", error); }
    refreshInventory();
    await Promise.all([loadActivityHistory(), loadReportsFromAPI()]);
}

startAuth();




/* =========================
   BACKUP & RESTORE
========================= */
const restoreForm = document.getElementById("restoreForm");
const backupFileInput = document.getElementById("backupFile");
const restoreBtn = document.getElementById("restoreBtn");
const backupMessage = document.getElementById("backupMessage");

if (restoreForm) {
    restoreForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const file = backupFileInput.files && backupFileInput.files[0];
        if (!file) {
            backupMessage.textContent = "ກະລຸນາເລືອກໄຟລ໌ Backup ກ່ອນ";
            backupMessage.className = "backup-message error";
            return;
        }
        if (!confirm("ຢືນຢັນການ Restore ບໍ? ຂໍ້ມູນໃນ Database ປັດຈຸບັນຈະຖືກແທນທີ່. ແນະນຳໃຫ້ດາວໂຫຼດ Backup ປັດຈຸບັນກ່ອນ.")) return;

        const formData = new FormData();
        formData.append("backup_file", file);
        restoreBtn.disabled = true;
        restoreBtn.textContent = "ກຳລັງກູ້ຄືນ...";
        backupMessage.textContent = "ກຳລັງກວດສອບໄຟລ໌ ແລະ ກູ້ຄືນຂໍ້ມູນ...";
        backupMessage.className = "backup-message";
        try {
            const response = await fetch("api/backup.php", { method: "POST", body: formData });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || "Restore ບໍ່ສຳເລັດ");
            backupMessage.textContent = result.message || "Restore ສຳເລັດ";
            backupMessage.className = "backup-message success";
            await loadMembersFromAPI();
            renderHistoryMembers();
            await loadLocationsFromAPI();
            await loadItemsFromAPI();
            renderLocations();
            try { await loadBorrowRecords(); } catch (error) { console.error(error); }
            refreshInventory();
            await Promise.all([loadActivityHistory(), loadReportsFromAPI()]);
            alert("ກູ້ຄືນຂໍ້ມູນສຳເລັດແລ້ວ. ໜ້າເວັບຈະໂຫຼດໃໝ່.");
            window.location.reload();
        } catch (error) {
            backupMessage.textContent = error.message;
            backupMessage.className = "backup-message error";
        } finally {
            restoreBtn.disabled = false;
            restoreBtn.textContent = "ກູ້ຄືນຂໍ້ມູນ";
        }
    });
}
