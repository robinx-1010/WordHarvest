import { Modal, Setting, type App } from "obsidian";

export type BlockIdPermissionChoice = "allow" | "deny" | "dismissed";

class BlockIdConfirmationModal extends Modal {
  private settled = false;

  constructor(
    app: App,
    private readonly paragraphText: string,
    private readonly proposedBlockId: string,
    private readonly resolveChoice: (choice: BlockIdPermissionChoice) => void,
  ) {
    super(app);
  }

  override onOpen(): void {
    this.setTitle("允许为原文添加 Block ID？");

    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("p", {
      text: "为了以后能从生词精确跳回原文，需要在当前普通段落末尾添加一个 Block ID。",
    });
    contentEl.createEl("pre", {
      text: this.paragraphText,
      cls: "wordharvest-block-id-preview",
    });

    const insertionPreview = contentEl.createEl("p", {
      text: "只会追加这个小标记，不会改写段落文字或其他内容：",
    });
    insertionPreview.createEl("code", {
      text: ` ^${this.proposedBlockId}`,
    });
    contentEl.createEl("p", {
      text: "这个选择会被记住：以后普通段落默认沿用，可在插件设置中重置。",
      cls: "wordharvest-block-id-note",
    });

    new Setting(contentEl)
      .addButton((button) => {
        button.setButtonText("不修改").onClick(() => {
          this.choose("deny");
        });
      })
      .addButton((button) => {
        button
          .setButtonText("允许并继续")
          .setCta()
          .onClick(() => {
            this.choose("allow");
          });
      });
  }

  override onClose(): void {
    this.contentEl.empty();
    this.resolveOnce("dismissed");
  }

  private choose(choice: Exclude<BlockIdPermissionChoice, "dismissed">): void {
    this.resolveOnce(choice);
    this.close();
  }

  private resolveOnce(choice: BlockIdPermissionChoice): void {
    if (this.settled) {
      return;
    }
    this.settled = true;
    this.resolveChoice(choice);
  }
}

export function confirmBlockIdAddition(
  app: App,
  paragraphText: string,
  proposedBlockId: string,
): Promise<BlockIdPermissionChoice> {
  return new Promise((resolve) => {
    new BlockIdConfirmationModal(
      app,
      paragraphText,
      proposedBlockId,
      resolve,
    ).open();
  });
}
