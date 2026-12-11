declare module 'react-native-vector-icons/MaterialCommunityIcons' {
  import React from 'react';
  import {TextProps} from 'react-native';

  export interface IconProps extends TextProps {
    name: string;
    size?: number;
    color?: string;
  }

  export default class MaterialCommunityIcons extends React.Component<IconProps> {}
}

declare module 'react-native-sqlite-storage' {
  export interface ResultSetRowList {
    length: number;
    item(index: number): any;
  }

  export interface ResultSet {
    insertId: number;
    rowsAffected: number;
    rows: ResultSetRowList;
  }

  export interface SQLiteDatabase {
    executeSql(
      statement: string,
      params?: any[],
    ): Promise<[ResultSet]>;
    close(): Promise<void>;
  }

  export interface DatabaseParams {
    name: string;
    location?: string;
  }

  const SQLite: {
    enablePromise(enable: boolean): void;
    openDatabase(params: DatabaseParams): Promise<SQLiteDatabase>;
  };

  export default SQLite;
}
