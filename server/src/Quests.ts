import { HandledRoute, ItemEventRouterDefinition } from "@spt/di/Router";
import { IPmcData } from "@spt/models/eft/common/IPmcData";
import { IItemEventRouterResponse } from "@spt/models/eft/itemEvent/IItemEventRouterResponse";
import { DatabaseService } from "@spt/services/DatabaseService";
import { inject, injectable } from "tsyringe";

import fs from "fs";
import { EventOutputHolder } from "@spt/routers/EventOutputHolder";
import { IAcceptQuestRequestData } from "@spt/models/eft/quests/IAcceptQuestRequestData";
import { RandomUtil } from "@spt/utils/RandomUtil";
import { KnightChatBot } from "./KnightChat";
import { KnightTrader } from "./Trader";

export const Quests = {
	"677687f2fa281ca31708b17a": {
		itemLocation: ["TarkovStreets"],
		itemId: "64e3b0f4e3b6f5a4a37e8c1d",
		itemContainer: {
			TarkovStreets: ["container_City_SE_02_DesignStuff_00003", "container_City_SE_02_DesignStuff_00004"],
		},
	},
};

@injectable()
export class PitQuestItemEventRouter extends ItemEventRouterDefinition {
	private _mydb: { [key: string]: any } = {};
	private _mydbplace = "";

	constructor(@inject("EventOutputHolder") protected eventOutputHolder: EventOutputHolder, @inject("DatabaseService") protected databaseService: DatabaseService, @inject("RandomUtil") protected randomUtil: RandomUtil) {
		super();
	}

	private _KnightChatBot: KnightChatBot;
	private _KnightTrader: KnightTrader;

	setKnightChatBot(knightChatBot: KnightChatBot, knightTrader: KnightTrader) {
		this._KnightChatBot = knightChatBot;
		this._KnightTrader = knightTrader;
	}

	public override getHandledRoutes(): HandledRoute[] {
		return [new HandledRoute("QuestAccept", false), new HandledRoute("QuestComplete", false)];
	}

	public override async handleItemEvent(eventAction: string, pmcData: IPmcData, body: any, sessionID: string): Promise<IItemEventRouterResponse> {
		if (eventAction == "QuestAccept") {
			const info: IAcceptQuestRequestData = body;

			// do updates on quests with dynamic objectives
			Object.keys(Quests).forEach(key => {
				let q = Quests[key];
				if (info.qid == key) {
					this._mydb.progress = this._mydb.progress || {};
					this._mydb.progress[sessionID] = this._mydb.progress[sessionID] || {};
					const userProgress = this._mydb.progress[sessionID];
					// - if quest is an item quest, decide where to put the item
					if (q.itemLocation) {
						let loc: string = this.randomUtil.getArrayValue(q.itemLocation);
						userProgress[key] = {
							itemLocation: loc,
							itemId: q.itemId,
							itemContainer: this.randomUtil.getArrayValue(<string[]>q.itemContainer[loc]),
						};

						// -- check if user already has the item
						if (!pmcData.Inventory.items.find(item => item._tpl == q.itemId)) {
							// -- update location container to spawn item
							let mapData = this.databaseService.getLocation(loc.toLowerCase());
							if (mapData) {
								mapData.staticContainers.staticForced = mapData.staticContainers.staticForced || [];
								mapData.staticContainers.staticForced.push({ containerId: userProgress[key].itemContainer, itemTpl: userProgress[key].itemId });
								mapData.staticContainers.staticContainers.forEach(container => {
									if (container.template.Id == userProgress[key].itemContainer) {
										container.probability = 1;
									}
								});
							}
						}
					}
				}
			});

			// - save progress
			if (this._mydb.progress) fs.writeFileSync(this._mydbplace + "progress.json", JSON.stringify(this._mydb.progress, null, 4));

			// - check if player accepted a hostile quest to Knight
			if (!pmcData.TradersInfo[this._KnightTrader.traderBase._id]?.disabled) this._KnightChatBot.reactToQuestAccept(sessionID, info.qid);
		} else if (eventAction == "QuestComplete") {
			if (!this._mydb?.progress || !this._mydb.progress[sessionID]) return;

			const info: IAcceptQuestRequestData = body;
			for (let k in this._mydb.progress[sessionID]) {
				let q = this._mydb.progress[sessionID][k];
				if (k == info.qid) {
					if (q.itemLocation) {
						let mapData = this.databaseService.getLocation(q.itemLocation.toLowerCase());
						if (mapData) {
							mapData.staticContainers.staticForced = mapData.staticContainers.staticForced || [];
							mapData.staticContainers.staticForced = mapData.staticContainers.staticForced.filter(container => container.itemTpl != q.itemId);
						}
					}
					delete this._mydb.progress[k];
					break;
				}
			}

			if (this._mydb.progress) fs.writeFileSync(this._mydbplace + "progress.json", JSON.stringify(this._mydb.progress, null, 4));
		}

		return {
			warnings: [],
			profileChanges: "",
		};
	}

	public ModDB(db: { [key: string]: any }, path: string) {
		this._mydb = db;
		this._mydbplace = path;
	}
}
