export type PartyMemberView = {
  userId: string;
  displayName: string;
  joinedAt: string;
  isLeader: boolean;
  mainRole: string | null;
  secondaryRole: string | null;
};

export type PartyRoomView = {
  id: string;
  webPartyCode: string;
  status: "OPEN" | "FULL";
  leaderId: string;
  updatedAt: string;
  maxMembers: number;
  members: PartyMemberView[];
  requirements: {
    roleId: string;
    count: number;
  }[];
};
