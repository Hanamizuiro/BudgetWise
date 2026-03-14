import React from "react";
import { render } from "@testing-library/react-native";

const mockMenuManagementScreen = jest.fn();

jest.mock("@/app/admin/menu-management", () => {
  const React = require("react");

  return function MockMenuManagementScreen(props: Record<string, unknown>) {
    mockMenuManagementScreen(props);
    return React.createElement(React.Fragment, null);
  };
});

import OwnerMenuManagementScreen from "@/app/(owner)/menu-management";

describe("Owner menu management route", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders menu management in owner-only mode", () => {
    render(<OwnerMenuManagementScreen />);

    expect(mockMenuManagementScreen).toHaveBeenCalled();
    const firstCallArgs = mockMenuManagementScreen.mock.calls[0] as unknown as [
      Record<string, unknown>,
    ];
    expect(firstCallArgs[0]).toMatchObject({
      ownerOnlyOverride: true,
    });
  });
});
